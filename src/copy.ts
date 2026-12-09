import { t } from './language'
import { SFTPFile, SFTPSession } from 'tabby-ssh'

export interface FileAccess extends Pick<SFTPSession, 'readdir' | 'mkdir' | 'rmdir' | 'unlink' | 'rename' | 'chmod'> {
    open (path: string, mode: number): Promise<{
        read (): Promise<Uint8Array>
        write (chunk: Uint8Array): Promise<void>
        close (): Promise<void>
    }>
    closed$?: SFTPSession['closed$']
}

// Флаги открытия файла в SFTP v3, используемые russh.
const READ = 1
const WRITE_CREATE = 2 | 8

export function copyable (file: SFTPFile): boolean {
    const type = file.mode & 0o170000
    return !file.isSymlink && (file.isDirectory || type === 0 || type === 0o100000)
}

export function child (directory: string, name: string): string {
    if (!name || name === '.' || name === '..' || /[/\x00]/.test(name)) {
        throw new Error(t('invalidFileName'))
    }
    return (directory || '.').replace(/\/$/, '') + '/' + name
}

export interface CopyOptions {
    snapshot?: boolean
    resized?: (size: number) => void
    adjustSize?: (delta: number) => void
    begin?: (name: string, size: number, from: string, to: string) => void
    progress?: (bytes: number) => void
    replace?: (partial: string, target: string) => Promise<void>
}

async function copyFile (
    source: FileAccess, directory: string, file: SFTPFile,
    target: FileAccess, destination: string, name: string,
    checkConnection: () => void, options: CopyOptions,
): Promise<number> {
    if (!copyable(file)) { throw new Error(t('selectARegularFile')) }
    const sourcePath = child(directory, file.name)
    const targetPath = child(destination, name)
    const size = file.size
    options.begin?.(file.name, size, sourcePath, targetPath)
    if (!options.replace && (await target.readdir(destination)).some(entry => entry.name === name)) {
        throw new Error(t('destinationFileAlreadyExists'))
    }
    const staging = child(destination, '.felwood-bridge-' + crypto.randomUUID())
    const partial = child(staging, 'data')
    await target.mkdir(staging)
    let written = 0
    let partialCreated = false
    try {
        const input = await source.open(sourcePath, READ)
        try {
            const output = await target.open(partial, WRITE_CREATE)
            partialCreated = true
            try {
                while (!options.snapshot || written < size) {
                    checkConnection()
                    const block = await input.read()
                    if (!block.length) { break }
                    const data = options.snapshot ? block.subarray(0, size - written) : block
                    await output.write(data)
                    written += data.length
                    options.progress?.(data.length)
                }
            } finally {
                await output.close()
            }
        } finally {
            await input.close()
        }
        if (written !== size) {
            if (!options.snapshot) { throw new Error(t('sourceFileSizeChanged')) }
            options.adjustSize?.(written - size)
            options.resized?.(written)
        }
        checkConnection()
        if (options.replace) { await options.replace(partial, targetPath) }
        else { await target.rename(partial, targetPath) }
        partialCreated = false
        return written
    } finally {
        if (partialCreated) { await target.unlink(partial) }
        await target.rmdir(staging)
    }
}

export async function inspectTree (source: FileAccess, directory: string, file: SFTPFile,
    destination: string, name: string, checkConnection: () => void, allowLinks = false) {
    const root = child(directory, file.name)
    const output = child(destination, name)
    // Сначала фиксируем дерево источника, чтобы создаваемые каталоги не попали в обход.
    const pending = [{ from: root, to: output }]
    let hasLinks = false
    const directories: string[] = []
    const files: { from: string, to: string, entry: SFTPFile }[] = []
    while (pending.length) {
        checkConnection()
        const current = pending.pop()!
        directories.push(current.to)
        for (const entry of await source.readdir(current.from)) {
            if (entry.name === '.' || entry.name === '..') { continue }
            if (allowLinks && entry.isSymlink) { hasLinks = true; continue }
            if (!copyable(entry)) { throw new Error(t('unsupportedType') + entry.name) }
            if (entry.isDirectory) {
                pending.push({ from: child(current.from, entry.name), to: child(current.to, entry.name) })
            } else {
                files.push({ ...current, entry })
            }
        }
    }
    return { directories, files, hasLinks }
}

export function preferArchive (tree: Awaited<ReturnType<typeof inspectTree>>): boolean {
    const count = tree.files.length
    const total = tree.files.reduce((sum, item) => sum + item.entry.size, 0)
    return tree.hasLinks || (count > 1 && total <= count * 256 * 1024)
}

export async function copyEntry (
    source: FileAccess, directory: string, file: SFTPFile,
    target: FileAccess, destination: string, name: string,
    checkConnection: () => void, plan?: Awaited<ReturnType<typeof inspectTree>>, options: CopyOptions = {},
): Promise<number> {
    if (!file.isDirectory) {
        if (options.snapshot) {
            const current = (await source.readdir(directory)).find(entry => entry.name === file.name)
            if (!current || current.isDirectory || !copyable(current)) { throw new Error(t('sourceChanged')) }
            options.adjustSize?.(current.size - file.size)
            file = current
        }
        return copyFile(source, directory, file, target, destination, name, checkConnection, options)
    }
    const { directories, files } = plan ?? await inspectTree(source, directory, file, destination, name, checkConnection)
    for (const path of directories) {
        checkConnection()
        if (options.replace) {
            const slash = path.lastIndexOf('/')
            const entry = (await target.readdir(path.slice(0, slash) || '/')).find(f => f.name === path.slice(slash + 1))
            if (entry) {
                if (!entry.isDirectory || entry.isSymlink) { throw new Error(t('destinationIsNotAFolder') + path) }
                continue
            }
        }
        await target.mkdir(path)
    }
    let total = 0
    for (const item of files) {
        const existing = options.replace && (await target.readdir(item.to)).find(f => f.name === item.entry.name)
        if (existing && (existing.isDirectory || !copyable(existing))) { throw new Error(t('incompatibleType') + item.entry.name) }
        total += await copyFile(source, item.from, item.entry, target, item.to, item.entry.name, checkConnection, { ...options, replace: existing ? options.replace : undefined })
    }
    return total
}
