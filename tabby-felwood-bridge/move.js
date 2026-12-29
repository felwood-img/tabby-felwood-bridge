"use strict";
const { createHash } = require('crypto');
const { promisify } = require('util');
const execFile = promisify(require('child_process').execFile);
const { dirname, join } = require('path').posix;
const { localFiles, renameLocal, publishLocalLink } = require('./local');
const { t } = require('./language');
// На macOS RENAME_EXCL атомарно отказывает при занятом имени, в том числе для папок.
const moveExclusive = `import ctypes, errno, os, sys
rename = ctypes.CDLL(None, use_errno=True).renamex_np
if rename(os.fsencode(sys.argv[1]), os.fsencode(sys.argv[2]), 4):
    code = ctypes.get_errno()
    if code in (errno.EXDEV, errno.ENOTSUP, errno.ENOSYS):
        print('copy')
    else:
        sys.exit(os.strerror(code))`;
exports.moveLocalExclusive = async (from, to) => {
    if (process.platform !== 'darwin') {
        return false;
    }
    try {
        const { stdout } = await execFile('/usr/bin/python3', ['-I', '-c', moveExclusive, from, to]);
        return stdout.trim() !== 'copy';
    }
    catch (error) {
        if (error.code === 'ENOENT') {
            return false;
        }
        throw new Error(error.stderr?.trim() || error.message);
    }
};
async function fingerprint(access, path, file, check) {
    if (file.isSymlink) {
        return access.readlink(path);
    }
    const input = await access.open(path, 1);
    const hash = createHash('sha256');
    try {
        let remaining = file.size;
        while (remaining > 0) {
            check();
            const data = await input.read();
            if (!data.length || data.length > remaining) {
                throw new Error(t('sourceChangedCopyRetained'));
            }
            hash.update(data);
            remaining -= data.length;
        }
        check();
        if ((await input.read()).length) {
            throw new Error(t('sourceChangedCopyRetained'));
        }
        return hash.digest('hex');
    }
    finally {
        await input.close();
    }
}
// Проверяем перемещаемый объект под отдельным именем. Новый файл, созданный по
// исходному пути после ротации, никогда не передаётся в unlink.
exports.removeCopiedTree = async (source, target, snapshot, destination, check) => {
    const root = snapshot[0].path;
    const stage = join(dirname(root), '.felwood-bridge-' + crypto.randomUUID());
    const pending = join(stage, 'data');
    let staged = false;
    check();
    await source.mkdir(stage);
    try {
        for (const { path, file } of snapshot.slice().reverse()) {
            check();
            if (file.isDirectory && !file.isSymlink) {
                await source.rmdir(path); // только пустая папка
                continue;
            }
            const output = destination + path.slice(root.length);
            const same = entry => entry && file.mode === entry.mode && file.size === entry.size &&
                file.isSymlink === entry.isSymlink && +file.modified === +entry.modified;
            const changed = () => new Error(t('sourceChangedCopyRetained') + ' · ' + path);
            const inspect = async () => (await source.readdir(stage)).find(entry => entry.name === 'data');
            const expected = await fingerprint(target, output, file, check);
            const destinationStat = file.isSymlink ? null : await target.stat(output);
            check();
            if (source === localFiles) {
                await renameLocal(path, pending);
            }
            else {
                await source.rename(path, pending);
            }
            staged = true;
            try {
                check();
                if (!same(await inspect()) || await fingerprint(source, pending, file, check) !== expected) {
                    throw changed();
                }
                if (destinationStat) {
                    const current = await target.stat(output);
                    if (current.isDirectory || current.isSymlink || current.size !== file.size ||
                        +current.modified !== +destinationStat.modified) {
                        throw changed();
                    }
                }
                else if (await target.readlink(output) !== expected) {
                    throw changed();
                }
                if (!same(await inspect())) {
                    throw changed();
                }
                check();
                await source.unlink(pending);
                staged = false;
            }
            catch (error) {
                try {
                    if (source === localFiles && (await inspect())?.isSymlink) {
                        await publishLocalLink(pending, path);
                    }
                    else {
                        await source.rename(pending, path);
                    }
                    staged = false;
                }
                catch {
                    throw new Error(String(error) + ' · ' + t('sourceRetainedAt', { path: pending }));
                }
                throw error;
            }
        }
        check();
    }
    finally {
        if (!staged) {
            await source.rmdir(stage);
        }
    }
};
