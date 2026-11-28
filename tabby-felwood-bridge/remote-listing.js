"use strict";
// Tabby 1.0.238 отбрасывает user/uid при преобразовании ответа READDIR.
// Расширяем преобразование только для обёртки этой панели, сохраняя имена, которые сервер уже передал.
exports.withOwners = (session, client) => {
    if (typeof session._makeFile !== 'function') {
        return session;
    }
    const listing = Object.create(session);
    listing._makeFile = (path, entry) => {
        const file = session._makeFile(path, entry);
        const { user, uid } = entry.metadata;
        file.owner = user || (uid == null ? undefined : String(uid));
        return file;
    };
    const owners = new Map();
    listing.readdir = async (directory) => {
        const files = await session.readdir.call(listing, directory);
        const ids = [...new Set(files.map(file => file.owner))].filter(id => /^\d{1,10}$/.test(id) && !owners.has(id));
        for (let offset = 0; offset < ids.length; offset += 128) {
            const batch = ids.slice(offset, offset + 128);
            // Один SSH-канал на группу UID. Числа проверены выше.
            const command = 'for uid in ' + batch.join(' ') +
                '; do name=$(id -nu "$uid" 2>/dev/null) && printf "%s\t%s\n" "$uid" "$name"; done; true';
            try {
                const result = await runChecked(client, command);
                for (const id of batch) {
                    owners.set(id, id);
                }
                for (const line of result.trimEnd().split('\n')) {
                    const [id, name] = line.split('\t');
                    if (name && owners.has(id)) {
                        owners.set(id, name);
                    }
                }
            }
            catch {
                break;
            }
        }
        for (const file of files) {
            file.owner = owners.get(file.owner) ?? file.owner;
        }
        return files;
    };
    return listing;
};
const { quote, runChecked } = require('./remote-command');
const path = require('path').posix;
// Некоторые серверы возвращают общий SFTP Failure на SETSTAT для каталогов.
exports.changeMode = async (access, client, directory, name, mode) => {
    try {
        await access.chmod(path.join(directory, name), mode);
    }
    catch (error) {
        if (!client || !/status_code:\s*Failure\b/.test(String(error))) {
            throw error;
        }
        const marker = '.felwood-bridge-' + crypto.randomUUID();
        const markerPath = path.join(directory, marker);
        await access.mkdir(markerPath);
        try {
            const target = quote('./' + name);
            const cwd = directory.startsWith('/') ? directory : './' + directory;
            await runChecked(client, 'cd ' + quote(cwd) + ' && test -d ' + quote(marker) +
                ' && test ! -L ' + target + ' && chmod ' + mode.toString(8) + ' -- ' + target);
        }
        finally {
            await access.rmdir(markerPath);
        }
    }
};
