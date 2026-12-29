"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.linkedDirectory = exports.ColumnLayout = exports.dragGrip = void 0;
const files_1 = require("./files");
// Имя занимает остаток ширины. У остальных колонок меняется левая граница.
const defaults = { name: 172, modified: 119, size: 85, mode: 65, owner: 86 };
const minimum = { name: 172, modified: 86, size: 62, mode: 59, owner: 58 };
function dragGrip(event, move, finish) {
    if (event.button !== 0 || !event.isPrimary) {
        return;
    }
    const grip = event.currentTarget;
    event.preventDefault();
    event.stopPropagation();
    grip.setPointerCapture(event.pointerId);
    const update = (next) => {
        if (next.pointerId === event.pointerId) {
            move(next);
        }
    };
    const end = (next) => {
        if (next.pointerId !== event.pointerId) {
            return;
        }
        grip.removeEventListener('pointermove', update);
        grip.removeEventListener('lostpointercapture', end);
        finish?.();
    };
    grip.addEventListener('pointermove', update);
    grip.addEventListener('lostpointercapture', end);
}
exports.dragGrip = dragGrip;
class ColumnLayout {
    constructor(key) {
        this.key = key;
        this.widths = { ...defaults };
        this.hidden = new Set();
        this.visible = files_1.columns;
        this.minimumWidth = 0;
        try {
            const saved = JSON.parse(localStorage.getItem(key) || '{}');
            for (const { key } of files_1.columns.slice(1)) {
                if (Array.isArray(saved.hidden) && saved.hidden.includes(key)) {
                    this.hidden.add(key);
                }
                if (Number.isFinite(saved.widths?.[key])) {
                    this.widths[key] = this.clamp(key, saved.widths[key]);
                }
            }
        }
        catch { /* Используем штатную раскладку. */ }
        this.update();
    }
    clamp(column, width) {
        return Math.max(minimum[column], Math.min(480, Math.round(width)));
    }
    update() {
        this.visible = files_1.columns.filter(c => !this.hidden.has(c.key));
        this.minimumWidth = this.visible.reduce((sum, c) => sum + this.widths[c.key], 0);
    }
    save() {
        try {
            localStorage.setItem(this.key, JSON.stringify({ widths: this.widths, hidden: [...this.hidden] }));
        }
        catch { /* Настройка останется в текущем окне. */ }
    }
    toggle(key) {
        if (key === 'name') {
            return;
        }
        if (!this.hidden.delete(key)) {
            this.hidden.add(key);
        }
        this.update();
        this.save();
    }
    reset() {
        this.widths = { ...defaults };
        this.hidden.clear();
        this.update();
        this.save();
    }
    resize(key, event) {
        const initial = this.widths[key];
        dragGrip(event, next => {
            this.widths[key] = this.clamp(key, initial + event.clientX - next.clientX);
            this.update();
        }, () => this.save());
    }
    step(key, event) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Enter') {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        this.widths[key] = event.key === 'Enter' ? defaults[key] :
            this.clamp(key, this.widths[key] + (event.key === 'ArrowLeft' ? 8 : -8));
        this.update();
        this.save();
    }
}
exports.ColumnLayout = ColumnLayout;
function linkedDirectory(path, root, other) {
    const clean = (value) => value.replace(/\/+$/, '') || '/';
    path = clean(path);
    root = clean(root);
    if (path === root) {
        return other;
    }
    const prefix = root === '.' ? '' : root === '/' ? '/' : root + '/';
    if (!path.startsWith(prefix) || path.startsWith('/') !== root.startsWith('/')) {
        return;
    }
    const suffix = path.slice(prefix.length);
    if (suffix.split('/').some(part => !part || part === '..' || part === '.')) {
        return;
    }
    return other === '.' ? suffix : other.replace(/\/+$/, '') + '/' + suffix;
}
exports.linkedDirectory = linkedDirectory;
