"use strict";
const { t } = require('./language');
// Поток между двумя процессами OpenSSH ограничен буферами Node и каналов ОС.
const { spawn, execFile } = require('child_process');
const { promisify } = require('util');
const { finished } = require('stream/promises');
const exec = promisify(execFile);
function quote(value) {
    return "'" + value.replace(/'/g, "'\\''") + "'";
}
async function sshOptions(endpoint) {
    const options = ['-T', '-o', 'BatchMode=yes', '-o', 'ForwardAgent=no', '-o', 'ClearAllForwardings=yes', '-o', 'StrictHostKeyChecking=yes'];
    if (process.env.FELWOOD_BRIDGE_SSH_CONFIG) {
        options.push('-F', process.env.FELWOOD_BRIDGE_SSH_CONFIG);
    }
    if (process.env.FELWOOD_BRIDGE_CONTROL_PATH) {
        options.push('-o', 'ControlPath=' + process.env.FELWOOD_BRIDGE_CONTROL_PATH);
    }
    if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(endpoint.alias)) {
        throw new Error(t('archiveModeRequiresAnOpensshAliasMatchingTheProfileName'));
    }
    options.push('-p', String(endpoint.port), '-l', endpoint.user, '--', endpoint.alias);
    const { stdout } = await exec('/usr/bin/ssh', ['-G', ...options]);
    const host = /^hostname (.+)$/m.exec(stdout)?.[1];
    if (host !== endpoint.host) {
        throw new Error(t('opensshAliasAddressDiffersFromTheTabbySshProfile'));
    }
    return options;
}
function run(options, command) {
    const proc = spawn('/usr/bin/ssh', [...options, command], { stdio: ['pipe', 'pipe', 'pipe'] });
    let error = '';
    proc.stderr.on('data', chunk => { error = (error + chunk.toString()).slice(-2048); });
    const done = new Promise((resolve, reject) => {
        proc.on('error', reject);
        proc.on('close', code => code === 0 ? resolve() : reject(new Error('SSH/tar: ' + (error || code))));
    });
    return { proc, done };
}
exports.transferArchive = async function (source, target, directory, staging, excluded, signal, progress) {
    const [from, to] = await Promise.all([sshOptions(source), sshOptions(target)]);
    signal.throwIfAborted();
    const reader = run(from, 'exec tar --exclude=' + quote(excluded) + ' -C ' + quote(directory) + ' -cf - .');
    const writer = run(to, 'exec tar --no-same-owner --no-same-permissions -C ' + quote(staging) + ' -xf -');
    reader.proc.stdin.end();
    writer.proc.stdout.resume();
    let bytes = 0;
    // Подписка и pipeline устанавливаются в одном синхронном проходе.
    reader.proc.stdout.on('data', block => { bytes += block.length; progress?.(block.length); });
    const stop = () => { reader.proc.kill(); writer.proc.kill(); };
    signal.addEventListener('abort', stop);
    try {
        const draining = finished(writer.proc.stdin);
        reader.proc.stdout.pipe(writer.proc.stdin);
        await Promise.all([reader.done, writer.done, draining]);
        signal.throwIfAborted();
        return bytes;
    }
    finally {
        signal.removeEventListener('abort', stop);
        stop();
    }
};
