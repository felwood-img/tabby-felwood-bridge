"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DirectoryComparison = exports.inventory = exports.orderFiles = exports.permissions = exports.formatSize = exports.columns = void 0;
const language_1 = require("./language");
const copy_1 = require("./copy");
exports.columns = [
    { key: 'name', title: (0, language_1.t)('name') }, { key: 'modified', title: (0, language_1.t)('modified') },
    { key: 'size', title: (0, language_1.t)('size') }, { key: 'mode', title: (0, language_1.t)('permissions') }, { key: 'owner', title: (0, language_1.t)('owner') },
];
const names = new Intl.Collator(language_1.locale, { numeric: true });
const numbers = new Intl.NumberFormat(language_1.locale, { maximumFractionDigits: 1 });
function formatSize(n) {
    const units = [(0, language_1.t)('b'), (0, language_1.t)('kib'), (0, language_1.t)('mib'), (0, language_1.t)('gib'), (0, language_1.t)('tib')];
    let i = 0;
    while (n >= 1024 && i < units.length - 1) {
        n /= 1024;
        i++;
    }
    return numbers.format(n) + ' ' + units[i];
}
exports.formatSize = formatSize;
function permissions(f) {
    return (f.mode & 0o7777).toString(8).padStart(4, '0');
}
exports.permissions = permissions;
function orderFiles(files, key, direction) {
    return files.filter(f => f.name !== '.' && f.name !== '..').sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) {
            return a.isDirectory ? -1 : 1;
        }
        let comparison;
        switch (key) {
            case 'name':
                comparison = names.compare(a.name, b.name);
                break;
            case 'modified':
                comparison = +a.modified - +b.modified;
                break;
            case 'mode':
                comparison = (a.mode & 0o7777) - (b.mode & 0o7777);
                break;
            case 'owner':
                comparison = names.compare(a.owner ?? '', b.owner ?? '');
                break;
            case 'size':
                comparison = a.size - b.size;
                break;
        }
        return direction * comparison || a.name.localeCompare(b.name);
    });
}
exports.orderFiles = orderFiles;
async function inventory(access, directory, entries, check) {
    const result = [];
    const pending = entries.map(file => ({ path: (0, copy_1.child)(directory, file.name), file }));
    while (pending.length) {
        check();
        const item = pending.pop();
        result.push(item);
        if (item.file.isDirectory && !item.file.isSymlink) {
            for (const file of await access.readdir(item.path)) {
                if (file.name !== '.' && file.name !== '..') {
                    pending.push({ path: (0, copy_1.child)(item.path, file.name), file });
                }
            }
        }
    }
    return result;
}
exports.inventory = inventory;
// Сравнение только двух открытых каталогов, без сетевых запросов и обхода вложенных папок.
class DirectoryComparison {
    constructor() {
        this.byName = new Map();
    }
    difference(file, opposite) {
        if (opposite !== this.listing) {
            this.listing = opposite;
            this.byName = new Map(opposite.map(other => [other.name, other]));
        }
        const match = this.byName.get(file.name);
        if (!match) {
            return 'missing';
        }
        if (file.isDirectory !== match.isDirectory || file.isSymlink !== match.isSymlink ||
            (!file.isDirectory && (file.size !== match.size ||
                Math.floor(+file.modified / 1000) !== Math.floor(+match.modified / 1000)))) {
            return 'different';
        }
        return;
    }
}
exports.DirectoryComparison = DirectoryComparison;
