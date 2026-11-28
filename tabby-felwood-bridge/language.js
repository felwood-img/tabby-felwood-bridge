"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.t = exports.locale = void 0;
const english = require("./locales/en.json");
const russian = require("./locales/ru.json");
const dictionaries = {
    en: english,
    ru: russian,
};
function systemLanguage() {
    try {
        const [preferred] = require('@electron/remote').app.getPreferredSystemLanguages();
        if (preferred) {
            return preferred;
        }
    }
    catch { /* Вне Electron используем локаль среды выполнения. */ }
    return globalThis.navigator?.language || Intl.DateTimeFormat().resolvedOptions().locale;
}
const preferred = systemLanguage().replace(/_/g, '-').toLowerCase();
exports.locale = [preferred, preferred.split('-')[0]].find(tag => Object.prototype.hasOwnProperty.call(dictionaries, tag)) ?? 'en';
function t(key, values) {
    const message = dictionaries[exports.locale][key] ?? english[key];
    return values ? message.replace(/\{(\w+)\}/g, (token, name) => String(values[name] ?? token)) : message;
}
exports.t = t;
