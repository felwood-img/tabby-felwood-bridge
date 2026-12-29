"use strict";
const fs = require('fs/promises');
const { constants, createReadStream } = require('fs');
const { createHash } = require('crypto');
const { dirname, join } = require('path');
const { quote } = require('./remote-command');
const { localFiles } = require('./local');
const { t } = require('./language');
// Один дескриптор на всю докачку. После смены имени лога продолжаем читать
// прежний файл. Проверка того же диапазона в конце выявляет перезапись на месте.
const script = `import sys, hashlib
path, offset, size, digest = sys.argv[1:]
offset, size = int(offset), int(size)
def checksum(f, count):
    h = hashlib.sha256()
    f.seek(0)
    while count:
        block = f.read(min(count, 1048576))
        if not block: return None
        h.update(block)
        count -= len(block)
    return h.digest()
with open(path, 'rb') as f:
    out = sys.stdout.buffer
    if checksum(f, offset) != bytes.fromhex(digest):
        out.write(b'0')
        sys.exit(0)
    out.write(b'1')
    while offset < size:
        block = f.read(min(1048576, size - offset))
        if not block: sys.exit(1)
        out.write(block)
        out.flush()
        if sys.stdin.buffer.read(1) != b'+': sys.exit(1)
        offset += len(block)
    out.write(checksum(f, size) or b'')`;
const blockSize = 1024 * 1024;
async function resumeStream(client, from, offset, size, hash, write, options, check) {
    const channel = await client.activateChannel(await client.openSessionChannel());
    const args = [script, from, String(offset), String(size), hash.copy().digest('hex')].map(quote);
    const subscriptions = [];
    let stderr = '';
    let abort;
    try {
        check();
        const finished = new Promise((resolve, reject) => {
            let buffer = Buffer.alloc(0);
            let accepted = false;
            let writing = false;
            abort = () => reject(new Error(t('transferCanceled')));
            options.signal?.addEventListener('abort', abort);
            subscriptions.push(channel.extendedData$.subscribe(([, data]) => {
                stderr = (stderr + Buffer.from(data).toString()).slice(-1024);
            }));
            subscriptions.push(channel.closed$.subscribe(() => {
                if (!accepted && (/python3.*(not found|command not found|No such file)/i.test(stderr) ||
                    buffer.equals(Buffer.from('0')))) {
                    resolve(false);
                    return;
                }
                if (!accepted || offset !== size || buffer.length !== 32 || !buffer.equals(hash.digest())) {
                    reject(new Error(stderr || t('sourceChanged')));
                }
                else {
                    resolve(true);
                }
            }));
            subscriptions.push(channel.data$.subscribe(data => {
                try {
                    check();
                    buffer = Buffer.concat([buffer, data]);
                    if (!accepted && buffer.length && buffer[0] === 49) {
                        accepted = true;
                        buffer = buffer.subarray(1);
                        options.restored(offset);
                    }
                    const count = Math.min(blockSize, size - offset);
                    if (writing || buffer.length > (count || 32)) {
                        throw new Error(t('sourceChanged'));
                    }
                    if (!accepted || !count || buffer.length < count) {
                        return;
                    }
                    const block = buffer;
                    buffer = Buffer.alloc(0);
                    writing = true;
                    hash.update(block);
                    write(block).then(async () => {
                        await options.wait?.();
                        offset += count;
                        writing = false;
                        check();
                        return channel.write(Buffer.from('+'));
                    }).catch(reject);
                }
                catch (error) {
                    reject(error);
                }
            }));
            channel.requestExec('python3 -I -c ' + args.join(' ')).catch(reject);
        });
        return await finished;
    }
    finally {
        if (abort) {
            options.signal?.removeEventListener('abort', abort);
        }
        subscriptions.forEach(sub => sub.unsubscribe());
        await channel.close().catch(() => { });
    }
}
exports.resumeDownload = async function (saved, key, source, client, from, to, expected, check, options) {
    const directory = dirname(from);
    const file = source.stat ? await source.stat(from) :
        (await source.readdir(directory)).find(entry => entry.fullPath === from || join(directory, entry.name) === from);
    if (!file || file.isDirectory || file.isSymlink) {
        throw new Error(t('sourceChanged'));
    }
    const size = file.size;
    options.adjustSize(size - expected);
    options.resized(size);
    let stage = saved.get(key);
    const retry = !!stage;
    if (!stage) {
        stage = await fs.mkdtemp(join(dirname(to), '.felwood-bridge-'));
    }
    const partial = join(stage, 'data');
    let keep = false;
    let input;
    try {
        const handle = await fs.open(partial, retry ? constants.O_RDWR | constants.O_NOFOLLOW : 'wx', 0o600);
        try {
            let offset = (await handle.stat()).size;
            const write = async (block) => {
                let written = 0;
                while (written < block.length) {
                    check();
                    const result = await handle.write(block, written, block.length - written, offset + written);
                    if (!result.bytesWritten) {
                        throw new Error(t('notSaved'));
                    }
                    written += result.bytesWritten;
                }
                options.progress(written);
                offset += written;
            };
            let resumed = false;
            if (retry && offset > 0 && offset <= size) {
                const hash = createHash('sha256');
                for await (const chunk of createReadStream(partial, { flags: constants.O_RDONLY | constants.O_NOFOLLOW })) {
                    check();
                    hash.update(chunk);
                }
                try {
                    resumed = await resumeStream(client, from, offset, size, hash, write, options, check);
                }
                catch (error) {
                    check();
                    keep = true;
                    throw error;
                }
            }
            if (!resumed) {
                check();
                if (offset) {
                    offset = 0;
                    await handle.truncate(0);
                }
                input = await source.open(from, 1);
                while (offset < size) {
                    await options.wait?.();
                    check();
                    let block;
                    try {
                        block = await input.read();
                    }
                    catch (error) {
                        check();
                        keep = offset > 0;
                        throw error;
                    }
                    if (!block.length) {
                        throw new Error(t('sourceFileSizeChanged'));
                    }
                    await write(block.subarray(0, size - offset));
                }
            }
            if (offset !== size) {
                throw new Error(t('sourceFileSizeChanged'));
            }
        }
        finally {
            await handle.close();
        }
        await options.wait?.();
        check();
        if (options.replace) {
            await options.replace(partial, to);
        }
        else {
            await localFiles.rename(partial, to);
        }
    }
    finally {
        if (input) {
            await input.close().catch(() => { });
        }
        if (keep) {
            saved.set(key, stage);
        }
        else {
            saved.delete(key);
            await exports.discardDownload(stage);
        }
    }
};
exports.discardDownload = async (stage) => {
    await fs.unlink(join(stage, 'data')).catch(error => { if (error.code !== 'ENOENT') {
        throw error;
    } });
    await fs.rmdir(stage);
};
