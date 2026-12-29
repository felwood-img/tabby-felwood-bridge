import { Column, columns } from './files'

// Имя занимает остаток ширины. У остальных колонок меняется левая граница.
const defaults: Record<Column, number> = { name: 172, modified: 119, size: 85, mode: 65, owner: 86 }
const minimum: Record<Column, number> = { name: 172, modified: 86, size: 62, mode: 59, owner: 58 }

export function dragGrip (event: PointerEvent, move: (next: PointerEvent) => void, finish?: () => void): void {
    if (event.button !== 0 || !event.isPrimary) { return }
    const grip = event.currentTarget as HTMLElement
    event.preventDefault()
    event.stopPropagation()
    grip.setPointerCapture(event.pointerId)
    const update = (next: PointerEvent) => {
        if (next.pointerId === event.pointerId) { move(next) }
    }
    const end = (next: PointerEvent) => {
        if (next.pointerId !== event.pointerId) { return }
        grip.removeEventListener('pointermove', update)
        grip.removeEventListener('lostpointercapture', end)
        finish?.()
    }
    grip.addEventListener('pointermove', update)
    grip.addEventListener('lostpointercapture', end)
}

export class ColumnLayout {
    widths = { ...defaults }
    hidden = new Set<Column>()
    visible = columns
    minimumWidth = 0

    constructor (private readonly key: string) {
        try {
            const saved = JSON.parse(localStorage.getItem(key) || '{}')
            for (const { key } of columns.slice(1)) {
                if (Array.isArray(saved.hidden) && saved.hidden.includes(key)) { this.hidden.add(key) }
                if (Number.isFinite(saved.widths?.[key])) { this.widths[key] = this.clamp(key, saved.widths[key]) }
            }
        } catch { /* Используем штатную раскладку. */ }
        this.update()
    }

    private clamp (column: Column, width: number): number {
        return Math.max(minimum[column], Math.min(480, Math.round(width)))
    }

    private update (): void {
        this.visible = columns.filter(c => !this.hidden.has(c.key))
        this.minimumWidth = this.visible.reduce((sum, c) => sum + this.widths[c.key], 0)
    }

    private save (): void {
        try { localStorage.setItem(this.key, JSON.stringify({ widths: this.widths, hidden: [...this.hidden] })) }
        catch { /* Настройка останется в текущем окне. */ }
    }

    toggle (key: Column): void {
        if (key === 'name') { return }
        if (!this.hidden.delete(key)) { this.hidden.add(key) }
        this.update()
        this.save()
    }

    reset (): void {
        this.widths = { ...defaults }
        this.hidden.clear()
        this.update()
        this.save()
    }

    resize (key: Column, event: PointerEvent): void {
        const initial = this.widths[key]
        dragGrip(event, next => {
            this.widths[key] = this.clamp(key, initial + event.clientX - next.clientX)
            this.update()
        }, () => this.save())
    }

    step (key: Column, event: KeyboardEvent): void {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Enter') { return }
        event.preventDefault()
        event.stopPropagation()
        this.widths[key] = event.key === 'Enter' ? defaults[key] :
            this.clamp(key, this.widths[key] + (event.key === 'ArrowLeft' ? 8 : -8))
        this.update()
        this.save()
    }
}

export function linkedDirectory (path: string, root: string, other: string): string | undefined {
    const clean = (value: string) => value.replace(/\/+$/, '') || '/'
    path = clean(path)
    root = clean(root)
    if (path === root) { return other }
    const prefix = root === '.' ? '' : root === '/' ? '/' : root + '/'
    if (!path.startsWith(prefix) || path.startsWith('/') !== root.startsWith('/')) { return }
    const suffix = path.slice(prefix.length)
    if (suffix.split('/').some(part => !part || part === '..' || part === '.')) { return }
    return other === '.' ? suffix : other.replace(/\/+$/, '') + '/' + suffix
}
