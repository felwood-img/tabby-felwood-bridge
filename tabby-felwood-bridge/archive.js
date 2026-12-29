"use strict";
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const { promisify } = require('util');
const execFile = promisify(require('child_process').execFile);
const { quote, runChecked } = require('./remote-command');
const { t } = require('./language');
// Один блок в полёте: следующий читается только после подтверждения от Mac.
const sendArchive = `import struct, subprocess, sys
with subprocess.Popen(['tar', '--exclude=' + sys.argv[2], '-C', sys.argv[1], '-cf', '-', '.'], stdout=subprocess.PIPE) as tar:
    try:
        while True:
            data = tar.stdout.read(1024 * 1024)
            if not data:
                if tar.wait(): sys.exit(1)
                sys.stdout.buffer.write(struct.pack('>I', 0))
                sys.stdout.buffer.flush()
                break
            sys.stdout.buffer.write(struct.pack('>I', len(data)) + data)
            sys.stdout.buffer.flush()
            if sys.stdin.buffer.read(1) != b'+': sys.exit(1)
    finally:
        tar.stdout.close()
        if tar.poll() is None: tar.terminate()`;
// Для локальной стороны используем тот же протокол блоков и подтверждений, что и для SSH.
function localChannel(fail) {
    const events = new EventEmitter();
    let processHandle;
    function stream(name) {
        return {
            subscribe(listener) {
                events.on(name, listener);
                return { unsubscribe: () => events.off(name, listener) };
            },
        };
    }
    return {
        data$: stream('data'),
        extendedData$: stream('stderr'),
        closed$: stream('closed'),
        async requestExec(command) {
            processHandle = spawn('/bin/sh', ['-c', command], {
                env: { ...process.env, PATH: '/usr/bin:/bin', COPYFILE_DISABLE: '1' },
            });
            processHandle.once('error', fail);
            processHandle.stdin.on('error', fail);
            processHandle.stdout.on('data', data => events.emit('data', data));
            processHandle.stderr.on('data', data => events.emit('stderr', [1, data]));
            processHandle.once('close', () => events.emit('closed'));
        },
        write(data) {
            return new Promise((resolve, reject) => {
                processHandle.stdin.write(data, error => error ? reject(error) : resolve());
            });
        },
        async eof() { processHandle.stdin.end(); },
        async close() {
            if (processHandle) {
                processHandle.stdin.destroy();
                processHandle.stdout.destroy();
                processHandle.kill();
            }
        },
    };
}
const extractArgs = ['--no-same-owner', '--no-same-permissions'];
exports.extractSavedArchive = async function (target, archive, staging, signal) {
    signal.throwIfAborted();
    const args = [...extractArgs, '-xf', archive, '-C', staging];
    if (target === null) {
        // Zone.js в Tabby меняет параметры обработчика, которые Node замораживает для execFile({ signal }).
        const task = execFile('/usr/bin/tar', args, { env: { ...process.env, COPYFILE_DISABLE: '1' } });
        const abort = () => task.child.kill();
        signal.addEventListener('abort', abort);
        try {
            await task;
        }
        catch (error) {
            if (signal.aborted) {
                throw new Error(t('transferCanceled'));
            }
            throw new Error(error.stderr?.trim() || t('tarExtractFailed'));
        }
        finally {
            signal.removeEventListener('abort', abort);
        }
    }
    else {
        await runChecked(target, 'tar ' + args.map(quote).join(' '), signal);
    }
};
exports.transferArchive = async function (source, target, directory, staging, excluded, signal, progress, archiveFile = '', wait) {
    const channels = [];
    const subscriptions = [];
    const marker = crypto.randomUUID();
    const errors = { reader: '', writer: '' };
    let reply = '';
    let bytes = 0;
    let ended = false;
    let buffer = Buffer.alloc(0);
    let stopped = false;
    let fail;
    const failure = new Promise((_, reject) => { fail = reject; });
    failure.catch(() => { });
    const abort = () => fail(new Error(t('transferCanceled')));
    async function open(client, side) {
        const channel = client === null ? localChannel(fail) : await client.activateChannel(await client.openSessionChannel());
        if (stopped) {
            await channel.close();
            throw new Error(t('transferCanceled'));
        }
        channels.push(channel);
        subscriptions.push(channel.extendedData$.subscribe(([, data]) => {
            errors[side] = (errors[side] + Buffer.from(data).toString()).slice(-2048);
        }));
        return channel;
    }
    signal.addEventListener('abort', abort);
    try {
        signal.throwIfAborted();
        const writer = await Promise.race([open(target, 'writer'), failure]);
        const reader = await Promise.race([open(source, 'reader'), failure]);
        let confirmSource;
        const sourceFinished = new Promise(resolve => { confirmSource = resolve; });
        let received = false;
        const finished = new Promise((resolve, reject) => {
            subscriptions.push(writer.data$.subscribe(data => { reply = (reply + Buffer.from(data).toString()).slice(-marker.length); }));
            subscriptions.push(writer.closed$.subscribe(() => {
                if (reply === marker) {
                    received = true;
                    resolve();
                }
                else {
                    reject(new Error(errors.writer || t(archiveFile ? 'tarSaveFailed' : 'tarExtractFailed')));
                }
            }));
        });
        finished.catch(fail);
        subscriptions.push(reader.closed$.subscribe(() => {
            if (!ended) {
                fail(new Error(errors.reader || t('tarSourceFailed')));
            }
        }));
        subscriptions.push(reader.data$.subscribe(data => {
            buffer = Buffer.concat([buffer, data]);
            if (buffer.length < 4) {
                return;
            }
            const size = buffer.readUInt32BE();
            if (size > 1048576 || buffer.length > size + 4) {
                fail(new Error(t('theServerDidNotConfirmCommandCompletion')));
                return;
            }
            if (buffer.length < size + 4) {
                return;
            }
            const block = buffer.subarray(4);
            buffer = Buffer.alloc(0);
            if (!size) {
                ended = true;
                confirmSource();
                if (!received) {
                    writer.eof().catch(error => { if (!received) {
                        fail(error);
                    } });
                }
                return;
            }
            writer.write(block).then(async () => {
                bytes += size;
                progress?.(size);
                await wait?.();
                if (!stopped) {
                    return reader.write(Buffer.from('+'));
                }
            }).catch(fail);
        }));
        const receive = archiveFile
            ? 'umask 077 && set -C && cat > ' + quote(archiveFile)
            : 'tar ' + extractArgs.join(' ') + ' -C ' + quote(staging) + ' -xf - && cat >/dev/null';
        await Promise.race([writer.requestExec(receive + ' && printf %s ' + quote(marker)), failure]);
        await Promise.race([reader.requestExec('python3 -c ' + quote(sendArchive) + ' ' + quote(directory) + ' ' + quote(excluded)), failure]);
        await Promise.race([Promise.all([sourceFinished, finished]), failure]);
        return bytes;
    }
    finally {
        stopped = true;
        signal.removeEventListener('abort', abort);
        subscriptions.forEach(subscription => subscription.unsubscribe());
        await Promise.all(channels.map(channel => channel.close().catch(() => { })));
    }
};
// Распаковываем только в чистый рабочий каталог. Слияние не должно идти
// через симлинки в существующем дереве получателя.
exports.mergeStagedArchive = async function (access, staging, destination, replace, check) {
    const { join } = require('path').posix;
    const { localFiles, renameLocal, publishLocalLink } = require('./local');
    const pending = [[staging, destination]];
    const moves = [];
    const empty = [];
    const folder = file => file.isDirectory && !file.isSymlink;
    const ordinary = file => file.isSymlink || (!file.isDirectory && [0, 0o100000].includes(file.mode & 0o170000));
    while (pending.length) {
        check();
        const [from, to] = pending.pop();
        const existing = new Map((await access.readdir(to)).map(entry => [entry.name, entry]));
        empty.push(from);
        for (const entry of await access.readdir(from)) {
            if (entry.name === '.' || entry.name === '..') {
                continue;
            }
            const source = join(from, entry.name);
            const target = join(to, entry.name);
            const old = existing.get(entry.name);
            if (old && folder(entry) && folder(old)) {
                pending.push([source, target]);
                continue;
            }
            if (old && (!ordinary(old) || !ordinary(entry) || !!old.isSymlink !== !!entry.isSymlink)) {
                throw new Error(t('incompatibleType') + target);
            }
            moves.push({ source, target, old, directory: folder(entry), link: entry.isSymlink });
        }
    }
    for (const move of moves) {
        check();
        if (move.old) {
            await replace(move.source, move.target);
        }
        else if (access === localFiles && move.link) {
            await publishLocalLink(move.source, move.target);
        }
        else if (access === localFiles && move.directory) {
            await renameLocal(move.source, move.target);
        }
        else {
            await access.rename(move.source, move.target);
        }
    }
    for (const path of empty.reverse()) {
        await access.rmdir(path);
    }
};
