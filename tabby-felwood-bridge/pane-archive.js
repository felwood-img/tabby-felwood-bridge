"use strict";
const { promisify } = require('util');
const execFile = promisify(require('child_process').execFile);
const { quote, runChecked } = require('./remote-command');
const { t } = require('./language');
const suffix = /(?:\.tar\.(?:gz|bz2|xz)|\.tgz|\.tar|\.zip|\.gz)$/i;
exports.archiveStem = name => name.replace(suffix, '');
exports.supportedArchive = name => suffix.test(name);
// Один и тот же обработчик работает в выбранном каталоге локально и через SSH.
const script = `
import gzip, json, os, shutil, stat, sys, tarfile, tempfile, zipfile
from pathlib import Path, PurePosixPath

def member_path(root, name, directory=False):
    path = PurePosixPath(name)
    if path.is_absolute() or '..' in path.parts or (not path.parts and not directory):
        raise ValueError(name)
    return root.joinpath(*path.parts)

def copy_member(root, name, directory, reader, mode):
    target = member_path(root, name, directory)
    if directory:
        target.mkdir(parents=True, exist_ok=True)
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        with reader() as source, target.open('xb') as output:
            shutil.copyfileobj(source, output)
        if mode:
            target.chmod(mode & 0o755)

def extract(name, root):
    if name.lower().endswith('.zip'):
        with zipfile.ZipFile(name) as archive:
            for entry in archive.infolist():
                mode = entry.external_attr >> 16
                if stat.S_IFMT(mode) not in (0, stat.S_IFREG, stat.S_IFDIR):
                    raise ValueError(entry.filename)
                copy_member(root, entry.filename, entry.is_dir(), lambda: archive.open(entry), mode)
    elif name.lower().endswith('.gz') and not name.lower().endswith('.tar.gz'):
        copy_member(root, name[:-3], False, lambda: gzip.open(name, 'rb'), 0)
    else:
        links, hardlinks = [], []
        with tarfile.open(name, 'r:*') as archive:
            for entry in archive:
                if entry.issym() or entry.islnk():
                    target = member_path(root, entry.name)
                    target.parent.mkdir(parents=True, exist_ok=True)
                    if entry.islnk():
                        hardlinks.append((target, member_path(root, entry.linkname)))
                    else:
                        if os.path.isabs(entry.linkname):
                            raise ValueError(entry.name)
                        links.append((target, entry.linkname))
                    continue
                if not (entry.isfile() or entry.isdir()):
                    raise ValueError(entry.name)
                copy_member(root, entry.name, entry.isdir(), lambda: archive.extractfile(entry), entry.mode)
        # Ссылки создаются последними, чтобы через них не записывались файлы.
        for target, original in hardlinks:
            if not original.is_file():
                raise ValueError(original)
            os.link(original, target)
        for target, link in links:
            target.symlink_to(link)
        base = root.resolve()
        for target, link in links:
            try:
                target.resolve().relative_to(base)
            except (ValueError, RuntimeError, OSError):
                raise ValueError(target)

def regular(entry):
    if not (entry.isfile() or entry.isdir()):
        raise ValueError(entry.name)
    return entry

def main():
    directory, action, encoded, *names = sys.argv[1:]
    outputs = json.loads(encoded)
    os.chdir(directory)
    os.umask(0o077)
    for n in outputs + names:
        if n in ('', '.', '..') or '/' in n:
            raise ValueError(n)
    for output in outputs:
        if os.path.lexists(output):
            raise FileExistsError(output)
    if action == 'archive':
        with tempfile.NamedTemporaryFile(dir='.') as tmp:
            with tarfile.open(fileobj=tmp, mode='w:gz', dereference=False) as archive:
                for name in names:
                    archive.add(name, filter=regular)
            tmp.flush()
            os.link(tmp.name, outputs[0])
    else:
        for name, output in zip(names, outputs):
            root = Path(output)
            root.mkdir()
            try:
                extract(name, root)
            except BaseException:
                shutil.rmtree(root)
                raise

try:
    main()
except Exception as error:
    sys.exit(str(error))
`;
exports.runPaneArchive = async (client, directory, kind, output, names) => {
    if (!names.length || (kind === 'extract' && !names.every(exports.supportedArchive))) {
        throw new Error(t('selectArchive'));
    }
    const outputs = [];
    if (kind === 'extract' && names.length > 1) {
        for (const name of names) {
            const stem = exports.archiveStem(name) || 'unpacked';
            let folder = stem;
            let i = 2;
            while (outputs.includes(folder)) {
                folder = stem + ' (' + i++ + ')';
            }
            outputs.push(folder);
        }
    }
    else {
        outputs.push(output);
    }
    const args = ['-I', '-c', script, directory, kind, JSON.stringify(outputs), ...names];
    if (client) {
        await runChecked(client, 'python3 ' + args.map(quote).join(' '));
    }
    else {
        try {
            await execFile('/usr/bin/python3', args);
        }
        catch (error) {
            throw new Error(error.stderr?.trim() || error.code);
        }
    }
};
