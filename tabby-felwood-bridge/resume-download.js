"use strict";
const fs = require('fs/promises');
const { constants, createReadStream } = require('fs');
const { createHash } = require('crypto');
const { dirname, join } = require('path');
const { checkedOutput, quote } = require('./remote-command');
const { localFiles } = require('./local');
const { t } = require('./language');
// При повторе сервер сверяет уже полученную часть и читает только остаток.
const script = `import sys, hashlib
path, offset, count, digest = sys.argv[1:]
with open(path, 'rb') as f:
    offset = int(offset)
    if digest:
        h = hashlib.sha256()
        remaining = offset
        while remaining:
            block = f.read(min(1048576, remaining))
            if not block: break
            h.update(block)
            remaining -= len(block)
        if remaining or h.hexdigest() != digest:
            sys.stdout.buffer.write(b'0')
            sys.exit(0)
        sys.stdout.buffer.write(b'1')
    f.seek(offset)
    sys.stdout.buffer.write(f.read(int(count)))`;
exports.resumeDownload = async function (saved, key, source, client, from, to, expected, check, options) {
    const directory = dirname(from);
    const file = (await source.readdir(directory)).find(entry => entry.fullPath === from || join(directory, entry.name) === from);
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
            let digest = '';
            if (retry && offset <= size) {
                const hash = createHash('sha256');
                for await (const chunk of createReadStream(partial)) {
                    check();
                    hash.update(chunk);
                }
                digest = hash.digest('hex');
            }
            if (offset > size) {
                offset = 0;
                await handle.truncate(0);
            }
            let ranged = retry && offset > 0;
            if (ranged) {
                // Проверяем префикс до записи или зачёта прогресса.
                let matches;
                try {
                    matches = (await range(offset, 0, digest)).toString() === '1';
                }
                catch (error) {
                    check();
                    if (!/python3.*(not found|command not found|No such file)/i.test(String(error))) {
                        keep = true;
                        throw error;
                    }
                }
                if (!matches) {
                    ranged = false;
                    offset = 0;
                    await handle.truncate(0);
                }
            }
            if (ranged) {
                options.restored(offset);
            }
            else {
                input = await source.open(from, 1);
            }
            while (offset < size) {
                check();
                let block;
                try {
                    block = ranged ? await range(offset, Math.min(1048576, size - offset), '') : await input.read();
                }
                catch (error) {
                    check();
                    keep = offset > 0;
                    throw error;
                }
                if (!block.length) {
                    options.adjustSize(offset - size);
                    options.resized(offset);
                    break;
                }
                block = block.subarray(0, size - offset);
                let written = 0;
                while (written < block.length) {
                    const result = await handle.write(block, written, block.length - written, offset + written);
                    if (!result.bytesWritten) {
                        throw new Error(t('notSaved'));
                    }
                    written += result.bytesWritten;
                }
                options.progress(written);
                offset += written;
            }
        }
        finally {
            await handle.close();
        }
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
    function range(offset, count, digest) {
        const args = [script, from, String(offset), String(count), digest].map(quote);
        return checkedOutput(client, 'python3 -c ' + args.join(' '), digest ? 1 : count);
    }
};
exports.discardDownload = async (stage) => {
    await fs.unlink(join(stage, 'data')).catch(error => { if (error.code !== 'ENOENT') {
        throw error;
    } });
    await fs.rmdir(stage);
};
