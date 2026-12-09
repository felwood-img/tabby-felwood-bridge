"use strict";
const { promisify } = require('util');
const execFile = promisify(require('child_process').execFile);
const { quote, runChecked } = require('./remote-command');
const suffix = /(?:\.tar\.(?:gz|bz2|xz)|\.tgz|\.tar|\.zip|\.gz)$/i;
exports.archiveStem = name => name.replace(suffix, '');
exports.supportedArchive = name => suffix.test(name);
// Один и тот же обработчик работает в выбранном каталоге локально и через SSH.
const script = `
import gzip, os, shutil, stat, sys, tarfile, tempfile, zipfile
from pathlib import Path, PurePosixPath

def copy_member(root, name, directory, reader, mode):
    path = PurePosixPath(name)
    if path.is_absolute() or '..' in path.parts or (not path.parts and not directory):
        raise ValueError(name)
    target = root.joinpath(*path.parts)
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
        with tarfile.open(name, 'r:*') as archive:
            for entry in archive:
                if not (entry.isfile() or entry.isdir()):
                    raise ValueError(entry.name)
                copy_member(root, entry.name, entry.isdir(), lambda: archive.extractfile(entry), entry.mode)

def regular(entry):
    if not (entry.isfile() or entry.isdir()):
        raise ValueError(entry.name)
    return entry

def main():
    directory, action, output, *names = sys.argv[1:]
    os.chdir(directory)
    os.umask(0o077)
    if any(n in ('', '.', '..') or '/' in n for n in [output] + names):
        raise ValueError(output)
    if os.path.lexists(output):
        raise FileExistsError(output)
    if action == 'archive':
        with tempfile.NamedTemporaryFile(dir='.') as tmp:
            with tarfile.open(fileobj=tmp, mode='w:gz', dereference=False) as archive:
                for name in names:
                    archive.add(name, filter=regular)
            tmp.flush()
            os.link(tmp.name, output)
    else:
        root = Path(output)
        root.mkdir()
        try:
            extract(names[0], root)
        except BaseException:
            shutil.rmtree(root)
            raise

try:
    main()
except Exception as error:
    sys.exit(str(error))
`;
exports.runPaneArchive = async (client, directory, kind, output, names) => {
    const args = ['-I', '-c', script, directory, kind, output, ...names];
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
