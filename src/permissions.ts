import { t } from './language'
import { SFTPFile } from 'tabby-ssh'

export type ListedFile = SFTPFile & { owner?: string }

export class PermissionDraft {
    readonly groups = [
        { label: t('owner'), bits: [0o400, 0o200, 0o100] },
        { label: t('group'), bits: [0o040, 0o020, 0o010] },
        { label: t('others'), bits: [0o004, 0o002, 0o001] },
    ]
    error = ''
    saving = false
    constructor (readonly name: string, public code: string) {}
    get valid (): boolean { return /^[0-7]{3,4}$/.test(this.code) }
    checked (bit: number): boolean { return this.valid && !!(parseInt(this.code, 8) & bit) }
    toggle (bit: number): void {
        if (this.valid) { this.code = (parseInt(this.code, 8) ^ bit).toString(8).padStart(4, '0') }
    }
}
