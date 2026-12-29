import { t, locale } from './language'
import { ListedFile } from './permissions'
import { SFTPFile } from 'tabby-ssh'
import { FileAccess, child } from './copy'

export type Column = 'name' | 'modified' | 'mode' | 'owner' | 'size'
export const columns: { key: Column, title: string }[] = [
    { key: 'name', title: t('name') }, { key: 'modified', title: t('modified') },
    { key: 'size', title: t('size') }, { key: 'mode', title: t('permissions') }, { key: 'owner', title: t('owner') },
]

const names = new Intl.Collator(locale, { numeric: true })
const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })

export function formatSize (n: number): string {
    const units = [t('b'), t('kib'), t('mib'), t('gib'), t('tib')]
    let i = 0
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++ }
    return numbers.format(n) + ' ' + units[i]
}

export function permissions (f: SFTPFile): string {
    return (f.mode & 0o7777).toString(8).padStart(4, '0')
}

export function orderFiles (files: ListedFile[], key: Column, direction: number): SFTPFile[] {
    return files.filter(f => f.name !== '.' && f.name !== '..').sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) { return a.isDirectory ? -1 : 1 }
        let comparison: number
        switch (key) {
            case 'name': comparison = names.compare(a.name, b.name); break
            case 'modified': comparison = +a.modified - +b.modified; break
            case 'mode': comparison = (a.mode & 0o7777) - (b.mode & 0o7777); break
            case 'owner': comparison = names.compare(a.owner ?? '', b.owner ?? ''); break
            case 'size': comparison = a.size - b.size; break
        }
        return direction * comparison || a.name.localeCompare(b.name)
    })
}

export async function inventory (access: FileAccess, directory: string, entries: SFTPFile[], check: () => void) {
    const result: {path: string, file: SFTPFile}[] = []
    const pending = entries.map(file => ({ path: child(directory, file.name), file }))
    while (pending.length) {
        check()
        const item = pending.pop()!
        result.push(item)
        if (item.file.isDirectory && !item.file.isSymlink) {
            for (const file of await access.readdir(item.path)) {
                if (file.name !== '.' && file.name !== '..') { pending.push({ path: child(item.path, file.name), file }) }
            }
        }
    }
    return result
}

// Сравнение только двух открытых каталогов, без сетевых запросов и обхода вложенных папок.
export class DirectoryComparison {
    private listing?: SFTPFile[]
    private byName = new Map<string, SFTPFile>()

    difference (file: SFTPFile, opposite: SFTPFile[]): 'missing' | 'different' | undefined {
        if (opposite !== this.listing) {
            this.listing = opposite
            this.byName = new Map(opposite.map(other => [other.name, other]))
        }
        const match = this.byName.get(file.name)
        if (!match) { return 'missing' }
        if (file.isDirectory !== match.isDirectory || file.isSymlink !== match.isSymlink ||
            (!file.isDirectory && (file.size !== match.size ||
                Math.floor(+file.modified / 1000) !== Math.floor(+match.modified / 1000)))) { return 'different' }
        return
    }
}
