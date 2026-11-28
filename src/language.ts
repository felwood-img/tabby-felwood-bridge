import english = require('./locales/en.json')
import russian = require('./locales/ru.json')

declare function require (module: '@electron/remote'): { app: { getPreferredSystemLanguages (): string[] } }

type MessageKey = keyof typeof english
const dictionaries: Record<string, Partial<Record<MessageKey, string>>> = {
    en: english,
    ru: russian,
}

function systemLanguage (): string {
    try {
        const [preferred] = require('@electron/remote').app.getPreferredSystemLanguages()
        if (preferred) { return preferred }
    } catch { /* Вне Electron используем локаль среды выполнения. */ }
    return globalThis.navigator?.language || Intl.DateTimeFormat().resolvedOptions().locale
}

const preferred = systemLanguage().replace(/_/g, '-').toLowerCase()
export const locale = [preferred, preferred.split('-')[0]].find(tag => Object.prototype.hasOwnProperty.call(dictionaries, tag)) ?? 'en'

export function t (key: MessageKey, values?: Record<string, string | number>): string {
    const message = dictionaries[locale][key] ?? english[key]
    return values ? message.replace(/\{(\w+)\}/g, (token, name) => String(values[name] ?? token)) : message
}
