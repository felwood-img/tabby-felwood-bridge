"use strict";
const { quote } = require('./remote-command');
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
exports.transferArchive = async function (source, target, directory, staging, excluded, signal, progress) {
    const channels = [];
    const subscriptions = [];
    const marker = crypto.randomUUID();
    let errors = '';
    let reply = '';
    let bytes = 0;
    let ended = false;
    let buffer = Buffer.alloc(0);
    let stopped = false;
    let fail;
    const failure = new Promise((_, reject) => { fail = reject; });
    failure.catch(() => { });
    const abort = () => fail(new Error(t('transferCanceled')));
    async function open(client) {
        const channel = await client.activateChannel(await client.openSessionChannel());
        if (stopped) {
            await channel.close();
            throw new Error(t('transferCanceled'));
        }
        channels.push(channel);
        subscriptions.push(channel.extendedData$.subscribe(([, data]) => {
            errors = (errors + Buffer.from(data).toString()).slice(-2048);
        }));
        return channel;
    }
    signal.addEventListener('abort', abort);
    try {
        signal.throwIfAborted();
        const writer = await Promise.race([open(target), failure]);
        const reader = await Promise.race([open(source), failure]);
        const finished = new Promise((resolve, reject) => {
            subscriptions.push(writer.data$.subscribe(data => { reply = (reply + Buffer.from(data).toString()).slice(-marker.length); }));
            subscriptions.push(writer.closed$.subscribe(() => {
                if (ended && reply === marker) {
                    resolve();
                }
                else {
                    reject(new Error(errors || t('theServerDidNotConfirmCommandCompletion')));
                }
            }));
        });
        finished.catch(fail);
        subscriptions.push(reader.closed$.subscribe(() => {
            if (!ended) {
                fail(new Error(errors || t('theServerDidNotConfirmCommandCompletion')));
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
                writer.eof().catch(fail);
                return;
            }
            writer.write(block).then(() => {
                bytes += size;
                progress?.(size);
                return reader.write(Buffer.from('+'));
            }).catch(fail);
        }));
        await Promise.race([writer.requestExec('tar --no-same-owner --no-same-permissions -C ' + quote(staging) + ' -xf - && printf %s ' + quote(marker)), failure]);
        await Promise.race([reader.requestExec('python3 -c ' + quote(sendArchive) + ' ' + quote(directory) + ' ' + quote(excluded)), failure]);
        await Promise.race([finished, failure]);
        return bytes;
    }
    finally {
        stopped = true;
        signal.removeEventListener('abort', abort);
        subscriptions.forEach(subscription => subscription.unsubscribe());
        await Promise.all(channels.map(channel => channel.close().catch(() => { })));
    }
};
