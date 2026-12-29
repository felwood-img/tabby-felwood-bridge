import { t } from './language'
import { SFTPFile, SFTPSession } from 'tabby-ssh'

export interface FileAccess extends Pick<SFTPSession, 'readdir' | 'mkdir' | 'rmdir' | 'unlink' | 'rename' | 'chmod'> {
    stat?: SFTPSession['stat']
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
    wait?: () => Promise<void>
    planned?: (count: number, size: number) => void
    destinationChecked?: boolean
    preserveMode?: boolean
    parallelLimit?: number
    trackFile?: (file: SFTPFile, from: string, to: string) => {
        progress: (bytes: number) => void
        resized: (size: number) => void
        finish: (success: boolean) => void
    }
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
    if (!options.destinationChecked && !options.replace && (await target.readdir(destination)).some(entry => entry.name === name)) {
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
                    if (options.wait) { await options.wait() }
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
        if (written !== size) { throw new Error(t('sourceFileSizeChanged')) }
        if (options.wait) { await options.wait() }
        if (options.preserveMode) { await target.chmod(partial, file.mode & 0o777) }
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
    const modes = new Map<string, number>([[output, file.mode]])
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
                const to = child(current.to, entry.name)
                modes.set(to, entry.mode)
                pending.push({ from: child(current.from, entry.name), to })
            } else {
                files.push({ ...current, entry })
            }
        }
    }
    return { directories, files, hasLinks, modes }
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
            const current = source.stat ? await source.stat(child(directory, file.name))
                : (await source.readdir(directory)).find(entry => entry.name === file.name)
            if (!current || current.isDirectory || !copyable(current)) { throw new Error(t('sourceChanged')) }
            options.adjustSize?.(current.size - file.size)
            file = current
        }
        return copyFile(source, directory, file, target, destination, name, checkConnection, options)
    }
    const { directories, files, modes } = plan ?? await inspectTree(source, directory, file, destination, name, checkConnection)
    options.planned?.(files.length, files.reduce((total, item) => total + item.entry.size, 0))
    // Новые каталоги пусты. При слиянии читаем каждый существующий каталог один раз.
    const listings = new Map<string, Map<string, SFTPFile>>()
    const created: string[] = []
    if (options.replace) {
        listings.set(destination, new Map((await target.readdir(destination)).map(f => [f.name, f])))
    }
    for (const path of directories) {
        if (options.wait) { await options.wait() }
        checkConnection()
        if (options.replace) {
            const slash = path.lastIndexOf('/')
            const entry = listings.get(path.slice(0, slash) || '/')?.get(path.slice(slash + 1))
            if (entry) {
                if (!entry.isDirectory || entry.isSymlink) { throw new Error(t('destinationIsNotAFolder') + path) }
                listings.set(path, new Map((await target.readdir(path)).map(f => [f.name, f])))
                continue
            }
        }
        await target.mkdir(path)
        created.push(path)
    }
    let total = 0
    let next = 0
    let failed = false
    async function worker (): Promise<void> {
        while (!failed && next < files.length) {
            const item = files[next++]
            let tracker: ReturnType<NonNullable<CopyOptions['trackFile']>> | undefined
            try {
                checkConnection()
                const existing = listings.get(item.to)?.get(item.entry.name)
                if (existing && (existing.isDirectory || !copyable(existing))) {
                    throw new Error(t('incompatibleType') + item.entry.name)
                }
                tracker = options.trackFile?.(item.entry, child(item.from, item.entry.name), child(item.to, item.entry.name))
                const bytes = await copyFile(source, item.from, item.entry, target, item.to, item.entry.name, checkConnection, {
                    ...options,
                    destinationChecked: true,
                    progress: tracker?.progress ?? options.progress,
                    resized: tracker?.resized ?? options.resized,
                    replace: existing ? options.replace : undefined,
                })
                total += bytes
                tracker?.finish(true)
            } catch (error) {
                failed = true
                tracker?.finish(false)
                throw error
            }
        }
    }
    const count = Math.min(files.length, Math.max(1, options.parallelLimit ?? 1))
    const results = await Promise.allSettled(Array.from({ length: count }, worker))
    for (const result of results) {
        if (result.status === 'rejected') { throw result.reason }
    }
    if (options.preserveMode) {
        for (const path of created.reverse()) {
            checkConnection()
            await target.chmod(path, modes.get(path)! & 0o777)
        }
    }
    return total
}
