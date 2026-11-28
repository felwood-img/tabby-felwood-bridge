"use strict";
const { t } = require('./language');
const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { quote, runChecked } = require('./remote-command');
exports.documentSize = async (file) => (await fs.promises.stat(file)).size;
exports.digest = async function (file) {
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(file, { flags: fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW })) {
        hash.update(chunk);
    }
    return hash.digest('hex');
};
// Редакторы могут сохранять документ через rename: следим за родительской папкой.
exports.watchDocument = function (file, changed, failed) {
    let timer;
    let revision = 0;
    const watcher = fs.watch(path.dirname(file), (_, name) => {
        if (name && name !== path.basename(file)) {
            return;
        }
        const current = ++revision;
        clearTimeout(timer);
        timer = setTimeout(async () => {
            try {
                const hash = await exports.digest(file);
                if (current === revision) {
                    changed(hash);
                }
            }
            catch (error) {
                if (current === revision && error.code !== 'ENOENT') {
                    failed(error);
                }
            }
        }, 350);
    });
    watcher.on('error', failed);
    return () => { revision++; clearTimeout(timer); watcher.close(); };
};
exports.publishDocument = async function (client, access, directory, name, file, baseline, expected, progress, check) {
    const stage = '.felwood-bridge-' + crypto.randomUUID();
    const stagePath = path.posix.join(directory, stage);
    await access.mkdir(stagePath);
    const pending = path.posix.join(stagePath, 'data');
    let created = false;
    try {
        const out = await access.open(pending, 10);
        created = true;
        const hash = createHash('sha256');
        try {
            for await (const block of fs.createReadStream(file, { flags: fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW })) {
                check?.();
                hash.update(block);
                await out.write(block);
                progress?.(block.length);
            }
        }
        finally {
            await out.close();
        }
        if (hash.digest('hex') !== expected) {
            throw new Error(t('fileSavedAgainConfirmTheLatestVersion'));
        }
        const original = quote('./' + name);
        const replacement = quote('./' + stage + '/data');
        const cwd = directory.startsWith('/') ? directory : './' + directory;
        // Проверяем исходник непосредственно перед атомарной заменой в той же ФС.
        const script = 'cd ' + quote(cwd) + ' && test -f ' + original + ' && test ! -L ' + original +
            ' && test -f ' + replacement +
            ' && cp --attributes-only --preserve=mode,ownership,xattr -- ' + original + ' ' + replacement +
            ' && sum=$(sha256sum < ' + original + ') && { test "${sum%% *}" = ' + quote(baseline) +
            ' || { echo ' + quote(t('fileOnTheServerHasChanged')) + ' >&2; exit 1; }; } && mv -fT -- ' + replacement + ' ' + original;
        check?.();
        await runChecked(client, script);
        created = false;
    }
    finally {
        if (created) {
            await access.unlink(pending);
        }
        await access.rmdir(stagePath);
    }
};
