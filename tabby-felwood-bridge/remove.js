"use strict";
const { t } = require('./language');
const { execFile } = require('child_process');
const { promisify } = require('util');
const exec = promisify(execFile);
const { quote, runChecked } = require('./remote-command');
// Метка подтверждает, что оболочка и SFTP видят один и тот же каталог.
exports.removeEntries = async function (access, directory, names, client) {
    if (!names.length || names.some(n => !n || n === '.' || n === '..' || /[/\0]/.test(n))) {
        throw new Error(t('invalidNameForDeletion'));
    }
    if (!client) {
        await exec('/bin/rm', ['-r', '--', ...names.map(n => './' + n)], { cwd: directory });
        return;
    }
    const marker = '.felwood-bridge-' + crypto.randomUUID();
    const markerPath = directory.replace(/\/$/, '') + '/' + marker;
    await access.mkdir(markerPath);
    try {
        const cwd = directory.startsWith('/') ? directory : './' + directory;
        const command = 'cd ' + quote(cwd) + ' && test -d ' + quote(marker) +
            ' && rm -r -- ' + names.map(n => quote('./' + n)).join(' ');
        await runChecked(client, command);
    }
    finally {
        await access.rmdir(markerPath);
    }
};
