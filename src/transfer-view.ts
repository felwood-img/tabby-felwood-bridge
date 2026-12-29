import { SFTPFile } from 'tabby-ssh'
import { locale, t } from './language'

export type ConflictKind = 'file' | 'folder' | 'archive' | 'incompatible'
export type Choice = 'replace' | 'newer' | 'differentSize' | 'skip' | 'rename' | 'cancel'
export interface Conflict {
    kind: ConflictKind
    path: string
    source: string
    destination: string
    file: SFTPFile
    existing: SFTPFile
    alternative: string
    canReplace: boolean
    policy: Choice
    all: boolean
    resolve: (choice: Choice) => void
}

export function evaluatePolicy (policy: Choice, source: SFTPFile, destination: SFTPFile): Choice {
    if (policy === 'newer') { return +source.modified > +destination.modified ? 'replace' : 'skip' }
    if (policy === 'differentSize') { return source.size !== destination.size ? 'replace' : 'skip' }
    return policy
}

export function alternativeName (name: string, directory: boolean, taken: (candidate: string) => boolean): string {
    const dot = name.lastIndexOf('.')
    const split = !directory && dot > 0 ? dot : name.length
    let suffix = 2
    let value: string
    do { value = name.slice(0, split) + ' (' + suffix++ + ')' + name.slice(split) } while (taken(value))
    return value
}

export function routeLabel (profile: string, directory: string): string {
    const leaf = directory.split('/').filter(Boolean).pop() || '/'
    return profile ? profile + ' · ' + leaf : leaf
}

const finishFormat = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

export function estimate (bytes: number, expected: number | undefined, rate: number): string {
    if (!expected || bytes >= expected || rate <= 0 || bytes <= 0) { return '' }
    const seconds = Math.ceil((expected - bytes) / rate)
    if (!Number.isFinite(seconds) || seconds > 86400 * 30) { return '' }
    const two = (n: number) => String(n).padStart(2, '0')
    const duration = (seconds >= 3600 ? Math.floor(seconds / 3600) + ':' : '') +
        two(Math.floor(seconds / 60) % 60) + ':' + two(seconds % 60)
    const end = new Date(Date.now() + seconds * 1000)
    const time = finishFormat.format(end)
    return t('remainingTime', { duration, time })
}

// Передатчики ждут один общий сигнал между блоками, не накапливая данные в памяти.
export class TransferClock {
    private started = performance.now()
    private stopped = 0
    private resume?: () => void
    private gate?: Promise<void>

    get paused (): boolean { return !!this.gate }
    get seconds (): number { return ((this.gate ? this.stopped : performance.now()) - this.started) / 1000 }

    pause (): void {
        if (this.gate) { return }
        this.stopped = performance.now()
        this.gate = new Promise<void>(resolve => { this.resume = resolve })
    }
    play (): void {
        if (!this.gate) { return }
        this.started += performance.now() - this.stopped
        this.gate = undefined
        this.resume?.()
        this.resume = undefined
    }
    async wait (): Promise<void> {
        while (this.gate) { await this.gate }
    }
}
