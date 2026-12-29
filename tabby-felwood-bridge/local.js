"use strict";
const fs = require('fs/promises');
const { homedir, userInfo } = require('os');
const path = require('path');
const currentUser = userInfo();
const localOwners = new Map([[currentUser.uid, Promise.resolve(currentUser.username)]]);
function ownerName(uid) {
    if (!localOwners.has(uid)) {
        localOwners.set(uid, execFile('/usr/bin/id', ['-nu', String(uid)])
            .then(({ stdout }) => stdout.trim() || String(uid), () => String(uid)));
    }
    return localOwners.get(uid);
}
exports.renameLocal = (from, to) => fs.rename(from, to);
// На macOS link() разыменовывает симлинк. Воссоздаём саму ссылку без перезаписи.
exports.publishLocalLink = async (from, to) => {
    await fs.symlink(await fs.readlink(from), to);
    await fs.unlink(from);
};
exports.resolveLocalLink = async (file) => {
    const fullPath = await fs.realpath(file);
    const stat = await fs.lstat(fullPath);
    return { fullPath, name: path.basename(fullPath), size: stat.size, mode: stat.mode, modified: stat.mtime,
        isDirectory: stat.isDirectory(), isSymlink: stat.isSymbolicLink() };
};
exports.localDirectoryTarget = async (file) => (await fs.stat(file)).isDirectory();
exports.homeDirectory = homedir;
exports.directoryPath = (base, input) => path.posix.normalize(input.startsWith('/') ? input : path.posix.join(base, input || '.'));
exports.localFiles = {
    readlink: file => fs.readlink(file),
    async stat(file) {
        const info = await fs.lstat(file);
        return { fullPath: file, name: path.basename(file), mode: info.mode, modified: info.mtime,
            size: info.size, isDirectory: info.isDirectory(), isSymlink: info.isSymbolicLink() };
    },
    async readdir(directory) {
        const files = [];
        for (const name of await fs.readdir(directory)) {
            const fullPath = path.join(directory, name);
            let stat;
            try {
                stat = await fs.lstat(fullPath);
            }
            catch (error) {
                if (error.code === 'ENOENT') {
                    continue;
                }
                throw error;
            }
            files.push({ name, fullPath, size: stat.size, mode: stat.mode, owner: await ownerName(stat.uid), modified: stat.mtime,
                isDirectory: stat.isDirectory(), isSymlink: stat.isSymbolicLink() });
        }
        return files;
    },
    async open(file, mode) {
        const handle = await fs.open(file, mode === 1 ? 'r' : 'wx', 0o600);
        return {
            async read() {
                const buffer = Buffer.allocUnsafe(256 * 1024);
                const { bytesRead } = await handle.read(buffer);
                return buffer.subarray(0, bytesRead);
            },
            async write(chunk) { await handle.writeFile(chunk); },
            close: () => handle.close(),
        };
    },
    chmod: (file, mode) => fs.chmod(file, mode),
    mkdir: directory => fs.mkdir(directory, { mode: 0o700 }),
    unlink: file => fs.unlink(file),
    rmdir: directory => fs.rmdir(directory),
    async rename(from, to) {
        // Публикация файла без перезаписи при одновременном создании цели.
        await fs.link(from, to);
        await fs.unlink(from);
    },
};
const execFile = require('util').promisify(require('child_process').execFile);
exports.editorDirectory = async () => {
    const directory = path.join(homedir(), 'Downloads', 'Felwood Bridge');
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    return fs.mkdtemp(path.join(directory, 'edit-'));
};
exports.pickEditorApplication = async () => {
    const { dialog } = require('@electron/remote');
    const result = await dialog.showOpenDialog({
        defaultPath: '/Applications',
        properties: ['openFile'],
        filters: [{ name: 'macOS', extensions: ['app'] }],
    });
    return result.canceled ? undefined : result.filePaths[0];
};
exports.openEditor = async (file, application = '') => {
    const absolute = path.resolve(file);
    if (application) {
        await execFile('/usr/bin/open', ['-a', application, absolute]);
        return;
    }
    for (const dir of ['/Applications', path.join(homedir(), 'Applications')]) {
        const sublime = path.join(dir, 'Sublime Text.app');
        if (await fs.access(sublime).then(() => true, () => false)) {
            await execFile('/usr/bin/open', ['-a', sublime, absolute]);
            return;
        }
    }
    await execFile('/usr/bin/open', ['-a', 'TextEdit', absolute]);
};
