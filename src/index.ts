import { t, locale } from './language'
import { quote, runChecked } from './remote-command'
import { changeMode, withOwners } from './remote-listing'
import { PermissionDraft } from './permissions'
import { digest, documentSize, publishDocument, watchDocument } from './edited-file'
import { removeEntries } from './remove'
import { template, styles } from './panel-view'
import { Column, columns, orderFiles, formatSize, permissions, inventory } from './files'
import { directoryPath, homeDirectory, localFiles, renameLocal, editorDirectory, openEditor } from './local'
import { transferArchive } from './archive'
import { CommonModule } from '@angular/common'
import { ChangeDetectorRef, Component, ComponentRef, ElementRef, QueryList, ViewChildren, ViewContainerRef, Inject, Injectable, Injector, NgModule, NgZone } from '@angular/core'
import { AppService, BaseTabComponent, SelectorOption, SelectorService, PartialProfile, PlatformService, ProfilesService, RecoveryToken, TabRecoveryProvider, ToolbarButtonProvider } from 'tabby-core'
import { FileAccess, child, copyEntry, copyable, inspectTree, preferArchive } from './copy'
import { SFTPFile, SFTPSession, SSHProfile, SSHTabComponent } from 'tabby-ssh'

class Panel {
    private static nextId = 0
    readonly id = ++Panel.nextId
    profileId = ''
    prefix = ''
    lastTyped = 0
    selected = ''
    directory: string = homeDirectory()
    draft = this.directory
    suggestions: string[] = []
    activeSuggestion = -1
    revision = 0

    edit (value: string): void {
        this.draft = value
        this.revision++
        this.suggestions = []
        this.activeSuggestion = -1
    }

    status = t('chooseAFolder')
    marked = new Set<string>()
    anchor = ''
    history: string[] = []
    folderSizes = new Map<string,string>()
    weight = ''
    sizeVersion = 0
    key: Column = 'name'
    direction = 1
    fileCount = 0
    readonly listings = new Map<string, {time: number, entries: SFTPFile[]}>()
    rememberListing (directory: string, entries: SFTPFile[]): void {
        if (entries.length > 5000) { return }
        this.listings.delete(directory)
        if (this.listings.size >= 12) { this.listings.delete(this.listings.keys().next().value) }
        this.listings.set(directory, { time: Date.now(), entries })
    }
    private rows: SFTPFile[] = []
    get files (): SFTPFile[] { return this.rows }
    set files (value: SFTPFile[]) {
        this.folderSizes = new Map()
        this.rows = orderFiles(value, this.key, this.direction)
        this.fileCount = this.rows.filter(f => !f.isDirectory).length
        this.marked = new Set(this.rows.filter(f => this.marked.has(f.name)).map(f => f.name))
        this.cancelSize()
    }
    cancelSize (): void { this.sizeVersion++; this.weight = '' }
    sort (key: Column): void {
        this.direction = this.key === key ? -this.direction : 1
        this.key = key
        this.rows = orderFiles(this.rows, key, this.direction)
    }
    consoleOpen = false
    consoleHeight = 180
    localTerminal?: ComponentRef<BaseTabComponent>
    terminal?: ComponentRef<SSHTabComponent>
    get tab (): SSHTabComponent | undefined { return this.terminal?.instance }
    sftp?: FileAccess
    generation = 0
    opening = ''
    busy = false

    reset (): void {
        this.prefix = ''
        this.listings.clear()
        this.history = []
        this.generation++
        this.edit(this.directory)
        const terminal = this.terminal
        this.consoleOpen = false
        this.localTerminal?.destroy()
        this.localTerminal = undefined
        this.terminal = undefined
        this.sftp = undefined
        this.selected = ''
        this.files = []
        this.busy = false
        this.opening = ''
        this.status = t('disconnected')
        terminal?.destroy()
    }
}

interface EditedDocument {
    file: string
    target: string
    baseline: string
    current: string
    acknowledged: string
    upload: (hash: string) => Promise<void>
    stop: () => void
    busy: boolean
    error: string
}

const bridgeRecoveryType = 'tabby-felwood-bridge'

@Component({ template, styles: [styles] })
export class BridgeTab extends BaseTabComponent {
    async getRecoveryToken (): Promise<RecoveryToken> {
        return { type: bridgeRecoveryType }
    }

    @ViewChildren('fileList') private fileLists!: QueryList<ElementRef<HTMLElement>>
    @ViewChildren('terminalHost', { read: ViewContainerRef }) private terminalHosts!: QueryList<ViewContainerRef>
    mode: 'auto' | 'sftp' | 'tar' = 'auto'
    readonly edited: EditedDocument[] = []
    readonly panels = [new Panel(), new Panel()]
    activeSide = 0
    @ViewChildren('contextMenu') private contextMenus!: QueryList<ElementRef<HTMLElement>>
    readonly connections = this.panels.map(panel => [panel])

    draggingTab?: Panel
    tabMenu?: { side: number, panel: Panel, x: number, y: number }

    tabColor (panel: Panel): string | undefined {
        return this.profiles.find(profile => profile.id === panel.profileId)?.color ?? undefined
    }

    startTabDrag (panel: Panel, event: DragEvent): void {
        if (this.locked || !event.dataTransfer) { event.preventDefault(); return }
        this.draggingTab = panel
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', String(panel.id))
    }

    dropTab (side: number, target: Panel, event: DragEvent): void {
        event.preventDefault()
        const group = this.connections[side]
        const from = this.draggingTab ? group.indexOf(this.draggingTab) : -1
        const to = group.indexOf(target)
        if (!this.locked && from >= 0 && to >= 0) {
            group.splice(to, 0, group.splice(from, 1)[0])
        }
        this.draggingTab = undefined
    }

    openTabMenu (side: number, panel: Panel, event: MouseEvent): void {
        event.preventDefault()
        if (this.locked || panel.busy) { return }
        this.menu = null
        this.tabMenu = { side, panel, x: Math.max(0, Math.min(event.clientX, innerWidth - 200)),
            y: Math.max(0, Math.min(event.clientY, innerHeight - 44)) }
    }

    async toggleConsole (panel: Panel): Promise<void> {
        if (!panel.sftp || panel.busy) { return }
        panel.consoleOpen = !panel.consoleOpen
        if (!panel.consoleOpen) {
            const terminal = panel.tab ?? panel.localTerminal?.instance
            terminal?.emitBlurred()
            this.focusList(panel)
            return
        }
        const generation = panel.generation
        try {
            if (!panel.profileId && !panel.localTerminal) {
                const params = await this.profilesService.newTabParametersForProfile({
                    id: 'local:default', type: 'local', name: this.connectionName(panel), options: { cwd: panel.directory },
                })
                if (!params || panel.generation !== generation || !panel.consoleOpen || panel.localTerminal) { return }
                const terminal = this.terminalHost(panel).createComponent(params.type)
                this.fitTerminalHost(terminal.location.nativeElement)
                panel.localTerminal = terminal
                Object.assign(terminal.instance, params.inputs)
                terminal.changeDetectorRef.detectChanges()
            }
            this.view.detectChanges()
            const terminal = panel.tab ?? panel.localTerminal?.instance
            terminal?.emitFocused()
        } catch (error) {
            if (generation === panel.generation) { panel.consoleOpen = false; panel.status = String(error) }
        }
    }

    private fitTerminalHost (element: HTMLElement): void {
        // Angular создаёт компонент Tabby вне области стилей родительского шаблона.
        Object.assign(element.style, { position: 'absolute', inset: '0', height: '100%', minHeight: '0', overflow: 'hidden', boxSizing: 'border-box' })
    }

    private terminalHost (panel: Panel): ViewContainerRef {
        return this.terminalHosts.find(container => container.element.nativeElement.parentElement.dataset.panel === String(panel.id))!
    }

    resizeConsole (panel: Panel, event: PointerEvent): void {
        if (event.button !== 0) { return }
        const grip = event.currentTarget as HTMLElement
        const area = grip.parentElement!.parentElement!
        const start = grip.parentElement!.offsetHeight
        const origin = event.clientY
        grip.setPointerCapture(event.pointerId)
        const move = (next: PointerEvent) => {
            panel.consoleHeight = Math.max(60, Math.min(area.clientHeight * 0.8, start + origin - next.clientY))
        }
        const finish = () => {
            grip.removeEventListener('pointermove', move)
            grip.removeEventListener('lostpointercapture', finish)
        }
        grip.addEventListener('pointermove', move)
        grip.addEventListener('lostpointercapture', finish)
        event.preventDefault()
    }

    private focusList (panel: Panel): void {
        this.fileLists.find(list => list.nativeElement.dataset.panel === String(panel.id))
            ?.nativeElement.focus({ preventScroll: true })
    }

    activate (side: number, panel: Panel): void {
        if (this.locked) { return }
        this.activeSide = side
        this.panels[side] = panel
        this.menu = null
        this.view.detectChanges()
        this.focusList(panel)
    }

    closeConnection (side: number, panel: Panel): void {
        if (this.locked) { return }
        const group = this.connections[side]
        const index = group.indexOf(panel)
        panel.reset()
        group.splice(index, 1)
        if (!group.length) { group.push(new Panel()) }
        if (this.panels[side] === panel) { this.activate(side, group[Math.max(0, index - 1)]) }
    }

    shortcutIndex (event: KeyboardEvent): number {
        if (event.isComposing || event.shiftKey || event.metaKey || event.altKey ||
            !(event.getModifierState('Fn') || event.ctrlKey)) { return -1 }
        return /^Digit[1-9]$/.test(event.code) ? Number(event.code.slice(-1)) - 1 : -1
    }

    connectionKey (side: number, event: KeyboardEvent): void {
        const panel = this.connections[side][this.shortcutIndex(event)]
        if (!panel || this.locked || this.menu || this.selector.active || this.editPrompt) { return }
        event.preventDefault()
        event.stopPropagation()
        this.activate(side, panel)
    }

    private editTimer?: ReturnType<typeof setTimeout>

    get autoUpload (): boolean {
        return localStorage.getItem('felwood-bridge.autoUpload') !== 'false'
    }

    setAutoUpload (enabled: boolean): void {
        localStorage.setItem('felwood-bridge.autoUpload', String(enabled))
        this.processSavedEdits()
    }

    private processSavedEdits (): void {
        clearTimeout(this.editTimer)
        if (!this.autoUpload) { return }
        const doc = this.edited.find(item => !item.busy && !item.error &&
            item.current !== item.baseline && item.current !== item.acknowledged)
        if (!doc) { return }
        if (this.locked) {
            this.editTimer = setTimeout(() => this.processSavedEdits(), 300)
            return
        }
        void this.uploadEdit(doc)
    }

    get editPrompt (): EditedDocument | undefined {
        return this.edited.find(doc => doc.error || (!this.autoUpload &&
            (doc.busy || (doc.current !== doc.baseline && doc.current !== doc.acknowledged))))
    }

    profiles: PartialProfile<SSHProfile>[] = []

    constructor (@Inject(Injector) injector: Injector,
        @Inject(ProfilesService) private profilesService: ProfilesService,
        @Inject(NgZone) private zone: NgZone,
        @Inject(PlatformService) private platform: PlatformService,
        @Inject(ChangeDetectorRef) private view: ChangeDetectorRef,
        @Inject(SelectorService) private selector: SelectorService) {
        super(injector)
        this.setTitle('Felwood Bridge')
    }

    async ngOnInit (): Promise<void> { await this.loadProfiles() }

    private async loadProfiles (): Promise<void> {
        this.profiles = (await this.profilesService.getProfiles()).filter(p => p.type === 'ssh' && !p.isTemplate && p.id)
    }

    connectionName (panel: Panel): string {
        return this.profiles.find(profile => profile.id === panel.profileId)?.name ?? t('myComputer')
    }

    private recentBridgeIds (): string[] {
        try {
            const ids = JSON.parse(localStorage.getItem('felwood-bridge.recentProfiles') ?? '[]')
            return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []
        } catch { return [] }
    }

    async chooseConnection (panel: Panel, add = false): Promise<void> {
        if (this.locked || this.selector.active) { return }
        await this.loadProfiles()
        const options = this.profiles.map(profile => ({
            ...this.profilesService.selectorOptionForProfile<SSHProfile, string>(profile),
            result: profile.id!,
        }))
        const byId = new Map(options.map(option => [option.result, option]))
        const recentIds = new Set([...this.recentBridgeIds(), ...this.profilesService.getRecentProfiles().map(p => p.id)])
        const recent = [...recentIds].map(id => id && byId.get(id)).filter((p): p is typeof options[number] => !!p)
            .slice(0, this.config.store.terminal.showRecentProfiles)
        const choices: SelectorOption<string>[] = [
            { name: t('myComputer'), result: '', icon: 'fas fa-desktop', weight: -recent.length - 1 },
            ...recent.map((option, i) => ({ ...option, group: t('recent'), weight: i - recent.length })),
            ...options,
        ]
        let id: string
        try { id = await this.zone.run(() => this.selector.show(t('chooseAConnection'), choices)) } catch { return }
        const side = this.panels.indexOf(panel)
        if (typeof id !== 'string' || side < 0 || this.locked) { return }
        const oppositeDirectory = this.panels[1 - side].directory
        if (add) {
            panel = new Panel()
            this.connections[side].push(panel)
            this.activate(side, panel)
        }
        await this.selectConnection(panel, id, oppositeDirectory)
    }

    async selectConnection (panel: Panel, id: string, oppositeDirectory = this.panels[1 - this.panels.indexOf(panel)]?.directory): Promise<void> {
        panel.reset()
        panel.profileId = id
        panel.directory = id ? '/' : homeDirectory()
        panel.edit(panel.directory)
        const initial = oppositeDirectory || panel.directory
        await this.connect(panel, initial, true)
    }

    private resolvePath (panel: Panel, input: string): string {
        if (input === '~' || input.startsWith('~/')) {
            return directoryPath(panel.profileId ? '.' : homeDirectory(), input.slice(2))
        }
        if (input === panel.directory || (!panel.directory.startsWith('/') && input.startsWith(panel.directory + '/'))) {
            return directoryPath('.', input)
        }
        return directoryPath(panel.directory, input)
    }

    async openDirectory (panel: Panel, requested?: string, remember = true): Promise<void> {
        if (this.copying || panel.busy) { return }
        const directory = requested ?? this.resolvePath(panel, panel.draft)
        const access = panel.sftp
        if (!access) {
            await this.connect(panel, directory)
            return
        }
        const generation = panel.generation
        panel.busy = true
        panel.edit(panel.draft)
        try {
            const saved = panel.listings.get(directory)
            const cached = saved && Date.now() - saved.time < 10000 ? saved.entries : undefined
            if (!cached) {
                panel.opening = directory
                this.view.detectChanges()
            }
            const entries = cached ?? await access.readdir(directory)
            if (panel.generation !== generation) { return }
            if (!cached) { panel.rememberListing(directory, entries) }
            if (remember && panel.directory !== directory) { panel.history.push(panel.directory) }
            panel.prefix = ''
            panel.marked.clear()
            panel.directory = directory
            panel.edit(directory)
            panel.selected = ''
            panel.files = entries
            panel.status = ''
        } catch (error) {
            if (panel.generation === generation) { panel.status = t('couldNotOpenFolder') + String(error) }
        } finally {
            if (panel.generation === generation) {
                panel.busy = false
                panel.opening = ''
                this.view.detectChanges()
            }
        }
    }

    switchPanel (index: number, event: KeyboardEvent): void {
        if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) { return }
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) { this.focusList(this.panels[1 - index]) }
    }

    async pathKey (panel: Panel, event: KeyboardEvent): Promise<void> {
        if (this.shortcutIndex(event) >= 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) { return }
        const options = panel.suggestions
        if (event.key === 'Enter') {
            event.preventDefault()
            if (panel.activeSuggestion >= 0) { panel.edit(options[panel.activeSuggestion]) }
            else { await this.openDirectory(panel) }
            return
        }
        if (event.key === 'Escape') { panel.edit(panel.draft); return }
        if (options.length && ['Tab','ArrowDown','ArrowUp'].includes(event.key)) {
            event.preventDefault()
            const step = event.key === 'ArrowUp' ? -1 : 1
            panel.activeSuggestion = panel.activeSuggestion < 0 && step < 0 ? options.length - 1
                : (panel.activeSuggestion + step + options.length) % options.length
            return
        }
        if (event.key !== 'Tab' || event.shiftKey) { return }
        event.preventDefault()
        const input = panel.draft
        if (!panel.sftp && panel.profileId) {
            await this.connect(panel)
            if (!panel.sftp) { return }
            panel.edit(input)
        }
        const access: FileAccess = panel.sftp ?? localFiles
        const revision = ++panel.revision
        const slash = input.lastIndexOf('/') + 1
        const parent = input.slice(0, slash)
        const prefix = input.slice(slash)
        try {
            const entries = await access.readdir(this.resolvePath(panel, parent))
            if (revision !== panel.revision) { return }
            const matches = entries.filter(f => f.isDirectory && f.name !== '.' && f.name !== '..'
                && f.name.startsWith(prefix)).map(f => parent + f.name + '/').sort()
            if (!matches.length) {
                panel.edit(input)
                panel.status = t('noMatchingFolders')
                return
            }
            let common = matches[0]
            for (const match of matches.slice(1)) {
                while (!match.startsWith(common)) { common = common.slice(0, -1) }
            }
            panel.edit(common)
            if (matches.length > 1) { panel.suggestions = matches }
        } catch (error) {
            if (panel.revision === revision) { panel.status = t('couldNotReadFolder') + String(error) }
        }
    }

    async connect (panel: Panel, requested = panel.directory, initial = false): Promise<void> {
        const profile = this.profiles.find(p => p.id === panel.profileId)
        if (panel.busy || panel.sftp || panel.tab) { return }
        const generation = ++panel.generation
        panel.busy = true
        panel.status = t('connectingViaSsh')
        try {
            if (!panel.profileId) {
                let directory = directoryPath(homeDirectory(), requested || '.')
                let entries: SFTPFile[]
                try {
                    entries = await localFiles.readdir(directory)
                } catch (error) {
                    if (!initial || directory === homeDirectory()) { throw error }
                    directory = homeDirectory()
                    entries = await localFiles.readdir(directory)
                }
                if (generation !== panel.generation) { return }
                panel.directory = directory
                panel.edit(directory)
                panel.rememberListing(directory, entries)
                panel.files = entries
                panel.sftp = localFiles
                panel.status = initial && directory !== directoryPath(homeDirectory(), requested) ? t('openedHomeFolder') : ''
                return
            }
            if (!profile) { throw new Error(t('profileNotFound')) }
            const host = this.terminalHost(panel)
            const terminal = host.createComponent(SSHTabComponent)
            this.fitTerminalHost(terminal.location.nativeElement)
            panel.terminal = terminal
            const tab = terminal.instance
            tab.profile = this.profilesService.getConfigProxyForProfile<SSHProfile>({
                ...profile, behaviorOnSessionEnd: 'keep',
                options: { ...profile.options, reuseSession: false, agentForward: false,
                    forwardedPorts: [], scripts: [], cwd: null, rememberCwd: false },
            })
            this.view.detectChanges()
            terminal.changeDetectorRef.detectChanges()
            tab.emitFocused()
            const deadline = Date.now() + 90000
            while (!tab.sshSession?.open) {
                if (generation !== panel.generation) { return }
                if (Date.now() >= deadline) { throw new Error(t('loginTimedOut')) }
                await new Promise(resolve => setTimeout(resolve, 200))
            }
            if (this.connections.flat().some(other => other !== panel && other.tab?.sshSession === tab.sshSession)) {
                throw new Error(t('tabbyReusedTheSshConnection'))
            }
            const sftp: SFTPSession = withOwners(await tab.sshSession.openSFTP(), tab.sshSession.ssh)
            if (generation !== panel.generation) { return }
            panel.sftp = sftp
            sftp.closed$.subscribe(() => {
                if (panel.sftp === sftp) { panel.reset() }
            })
            const preferred = requested || '/'
            const candidates = initial ? [preferred, '/', '.'] : preferred === '/' ? ['/', '.'] : [preferred]
            const paths = [...new Set(candidates)]
            for (const directory of paths) {
                if (generation !== panel.generation) { return }
                let entries: SFTPFile[]
                try {
                    entries = await sftp.readdir(directory)
                } catch (error) {
                    if (directory === paths[paths.length - 1]) { throw error }
                    continue
                }
                if (generation !== panel.generation) { return }
                panel.directory = directory
                const display = directory === '.' ? '~' : directory
                panel.edit(display)
                panel.rememberListing(directory, entries)
                panel.files = entries
                panel.status = directory === preferred ? '' : t('folderFallback', {requested: preferred, opened: display})
                break
            }
            const limit = this.config.store.terminal.showRecentProfiles
            const ids = [panel.profileId, ...this.recentBridgeIds().filter(id => id !== panel.profileId)]
            localStorage.setItem('felwood-bridge.recentProfiles', JSON.stringify(ids.slice(0, limit)))
            tab.emitBlurred()
        } catch (error) {
            if (generation === panel.generation) {
                panel.reset()
                panel.status = t('connectionError') + (error instanceof Error ? error.message : String(error))
            }
        } finally {
            if (generation === panel.generation) { panel.busy = false }
        }
    }

    readonly t = t
    readonly copyable = copyable
    copying = false
    transferStatus = ''

    menuOpen = false
    job?: AbortController
    rows: { name: string, route: string, size: number, bytes: number, state: string }[] = []
    private beginRow (name: string, size: number, route: string): void {
        const previous = this.rows[0]
        if (previous?.state === t('transferring')) { previous.state = t('done') }
        this.rows.unshift({ name, route, size, bytes: 0, state: t('transferring') })
        this.rows.length = Math.min(this.rows.length, 4)
    }
    private finishRows (state: string): void {
        if (this.rows[0]?.state === t('transferring')) { this.rows[0].state = state }
    }
    private lastPaint = 0
    conflict?: { path: string, canReplace: boolean, directory: boolean, all: boolean, resolve: (choice: string) => void }
    private choices = new Map<boolean, string>()

    transferredBytes = 0
    expectedBytes?: number

    private completedStatus (message: string): string {
        return message + ' · ' + new Date().toLocaleTimeString(locale, { hour12: false })
    }

    private startTransfer (message: string, expectedBytes?: number): void {
        this.job = new AbortController()
        this.transferStatus = message
        this.transferredBytes = 0
        this.expectedBytes = expectedBytes
        this.choices.clear()
    }
    private recordBytes = (delta: number): void => {
        this.transferredBytes += delta
        if (this.rows[0]) { this.rows[0].bytes += delta }
        if (Date.now() - this.lastPaint >= 100) {
            this.lastPaint = Date.now()
            this.view.detectChanges()
        }
    }
    private checkTransfer = (): void => {
        if (this.job?.signal.aborted) { throw new Error(t('transferCanceled')) }
    }
    cancelTransfer (): void {
        this.job?.abort()
        this.conflict?.resolve('cancel')
    }
    chooseConflict (choice: string): void {
        const prompt = this.conflict
        if (!prompt) { return }
        if (prompt.all && choice !== 'cancel') { this.choices.set(prompt.canReplace, choice) }
        prompt.resolve(choice)
    }


    isDirectory (panel: Panel): boolean {
        return panel.files.some(f => f.name === panel.selected && f.isDirectory && !f.isSymlink)
    }

    readonly columns = columns
    readonly formatSize = formatSize
    readonly permissions = permissions
    readonly actions = [
        { id: 'copy', label: t('copy'), keys: ['F5'] },
        { id: 'move', label: t('move'), keys: ['F6'] },
        { id: 'path', label: t('copyPath'), keys: ['⌥⌘C'] },
        { id: 'download', label: t('downloadToMac'), keys: ['⇧F5'] },
        { id: 'rename', label: t('rename'), keys: ['F2', '⇧F6'] },
        { id: 'delete', label: t('delete'), keys: ['F8'] },
    ]
    menu: {panel: Panel, x: number, y: number} | null = null
    pending: {panel: Panel, kind: string, names: string[], name: string, directory: string, access: FileAccess} | null = null
    private working = false
    rights: { draft: PermissionDraft, panel: Panel, directory: string, access: FileAccess } | null = null

    editPermissions (p: Panel, file: SFTPFile): void {
        if (this.locked || p.busy || !p.sftp || file.isSymlink) { return }
        this.rights = { draft: new PermissionDraft(file.name, permissions(file)), panel: p,
            directory: p.directory, access: p.sftp }
    }

    async savePermissions (): Promise<void> {
        const edit = this.rights
        if (!edit || edit.draft.saving || !edit.draft.valid) { return }
        const { draft, panel, directory, access } = edit
        draft.saving = true
        draft.error = ''
        try {
            if (panel.sftp !== access || panel.directory !== directory) { throw new Error(t('connectionOrPathChanged')) }
            const current = (await access.readdir(directory)).find(f => f.name === draft.name)
            if (!current || current.isSymlink) { throw new Error(t('itemIsMissingOrIsASymbolicLink')) }
            const mode = parseInt(draft.code, 8)
            child(directory, draft.name)
            await changeMode(access, panel.tab?.sshSession?.ssh, directory, draft.name, mode)
            this.invalidateListings()
            await this.refresh(panel)
            const updated = panel.files.find(f => f.name === draft.name)
            if (!updated || (updated.mode & 0o7777) !== mode) { throw new Error(t('theFilesystemDidNotConfirmTheNewPermissions')) }
            this.rights = null
            this.transferStatus = t('permissionsSaved') + draft.name + ' · ' + permissions(updated)
        } catch (error) {
            const message = String(error)
            draft.error = /permission|denied|not permitted|EACCES|EPERM/i.test(message)
                ? t('permissionDeniedWhenChangingTheMode') + message : t('couldNotChangePermissions') + message
        } finally { draft.saving = false }
    }

    get locked (): boolean { return !!this.job || this.working || this.copying || !!this.pending || !!this.rights }

    async reconnect (p: Panel): Promise<void> {
        const path = this.resolvePath(p, p.draft)
        p.reset()
        await this.connect(p, path)
    }

    async navigate (p: Panel, path: string): Promise<void> {
        if (!this.locked) { await this.openDirectory(p, directoryPath(p.directory, path)) }
    }

    fileName (_index: number, file: SFTPFile): string { return file.name }

    crumbPath (_index: number, crumb: { path: string }): string { return crumb.path }

    crumbs (p: Panel) {
        const absolute = p.directory.startsWith('/')
        let path = absolute ? '/' : '.'
        const result = [{ label: absolute ? '/' : '~', path }]
        for (const part of p.directory.split('/').filter(n => n && n !== '.')) {
            path = directoryPath(path, part)
            result.push({ label: part, path })
        }
        return result
    }

    listKey (p: Panel, e: KeyboardEvent): void {
        if (this.shortcutIndex(e) >= 0 || this.locked || p.busy || e.isComposing) { return }
        const key = e.code === 'KeyC' ? 'C' : e.key
        const shortcut = (e.ctrlKey ? '⌃' : '') + (e.shiftKey ? '⇧' : '') +
            (e.altKey ? '⌥' : '') + (e.metaKey ? '⌘' : '') + key
        const action = this.actions.find(item => item.keys.includes(shortcut))
        if (action) {
            e.preventDefault()
            e.stopPropagation()
            if (!e.repeat) { this.choose(p, action.id) }
            return
        }
        if (e.metaKey || e.ctrlKey || e.altKey) { return }
        if (e.key === 'Backspace') {
            e.preventDefault()
            p.prefix = ''
            void this.navigate(p, '..')
            return
        }
        const index = p.files.findIndex(f => f.name === p.selected)
        if (!e.shiftKey && (e.key === 'F4' || e.key === 'F7')) {
            e.preventDefault()
            e.stopPropagation()
            if (e.key === 'F7') { this.newFolder(p) }
            else if (index >= 0 && !p.files[index].isDirectory) { void this.openItem(p,p.files[index]) }
            return
        }
        if (e.key === 'Enter' && index >= 0) {
            e.preventDefault()
            void this.openItem(p,p.files[index])
            return
        }
        let next: SFTPFile | undefined
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            const step = e.key === 'ArrowDown' ? 1 : -1
            next = p.files[Math.max(0,Math.min(p.files.length-1,index+step))]
        } else if (e.key === 'Tab' && !e.shiftKey && p.prefix) {
            const matches = p.files.filter(f => f.name.toLocaleLowerCase().startsWith(p.prefix))
            if (matches.length < 2) { return }
            e.preventDefault()
            const pos = matches.findIndex(f => f.name === p.selected)
            next = matches[(pos + 1) % matches.length]
        } else if (e.key.length === 1) {
            e.preventDefault()
            const now = Date.now()
            p.prefix = (now - p.lastTyped > 1200 ? '' : p.prefix) + e.key.toLocaleLowerCase()
            p.lastTyped = now
            next = p.files.find(f => f.name.toLocaleLowerCase().startsWith(p.prefix))
        } else if (e.key === 'Escape') { p.prefix = '' }
        if (next) {
            p.marked = new Set([next.name])
            p.anchor = p.selected = next.name
            p.cancelSize()
            const row = (e.currentTarget as HTMLElement).querySelectorAll('tbody tr[data-file]')[p.files.indexOf(next)]
            row?.scrollIntoView({block:'nearest'})
        }
    }

    async back (p: Panel): Promise<void> {
        const path = p.history[p.history.length - 1]
        if (path === undefined || this.locked) { return }
        await this.openDirectory(p, path, false)
        if (p.directory === path) { p.history.pop() }
    }

    async openItem (p: Panel, f: SFTPFile): Promise<void> {
        if (!p.sftp || this.locked || !copyable(f)) { return }
        if (f.isDirectory) { await this.navigate(p, f.name); return }
        try {
            const source = p.sftp
            let path = child(p.directory, f.name)
            if (p.profileId) {
                const directory = p.directory
                const session = p.tab?.sshSession
                if (!session?.open) { throw new Error(t('sshConnectionClosed')) }
                const local = await editorDirectory()
                await copyEntry(source, directory, f, localFiles, local, f.name, () => {
                    if (source !== p.sftp) { throw new Error(t('connectionClosed')) }
                })
                path = child(local, f.name)
                const baseline = await digest(path)
                if (p.sftp !== source) { throw new Error(t('connectionClosed')) }
                const doc: EditedDocument = {
                    file: path, target: session.profile.name + ' · ' + child(directory, f.name),
                    baseline, current: baseline, acknowledged: baseline, busy: false, error: '',
                    stop: () => {},
                    upload: async hash => {
                        if (!session.open) { throw new Error(t('originalSshConnectionClosedLocalCopySaved') + path) }
                        await publishDocument(session.ssh, source, directory, f.name, path, doc.baseline, hash, this.recordBytes, this.checkTransfer)
                    },
                }
                doc.stop = watchDocument(path, (hash: string) => this.zone.run(() => {
                    if (doc.current === hash) { return }
                    doc.current = hash
                    doc.error = ''
                    this.processSavedEdits()
                }), (error: Error) => this.zone.run(() => { doc.error = error.message }))
                this.edited.push(doc)
                p.status = t('localCopyForEditing') + path
            }
            await openEditor(path)
        } catch (error) { p.status = String(error) }
    }

    async uploadEdit (doc: EditedDocument): Promise<void> {
        if (this.locked || doc.busy || doc.current === doc.baseline) { return }
        this.startTransfer(t('savingToServer'))
        const version = doc.current
        doc.busy = true
        doc.error = ''
        try {
            const size = await documentSize(doc.file)
            this.expectedBytes = size
            this.beginRow(doc.file, size, doc.target)
            this.checkTransfer()
            await doc.upload(version)
            this.invalidateListings()
            this.finishRows(t('done'))
            doc.baseline = doc.acknowledged = version
            this.transferStatus = this.completedStatus(t('savedToServer')) + ' · ' + doc.target
        } catch (error) {
            this.finishRows(this.job?.signal.aborted ? t('canceled') : t('error'))
            this.transferStatus = t('notSaved') + String(error)
            if (doc.current === version || this.job?.signal.aborted) { doc.error = String(error) }
        }
        finally { doc.busy = false; this.job = undefined; this.processSavedEdits() }
    }

    pick (p: Panel, f: SFTPFile, event: MouseEvent): void {
        if (this.locked || event.button !== 0) { return }
        p.cancelSize()
        if (event.shiftKey && p.anchor) { this.range(p, f.name); return }
        if (!event.ctrlKey && !event.metaKey) { p.marked.clear() }
        if (p.marked.has(f.name)) { p.marked.delete(f.name) } else { p.marked.add(f.name) }
        p.anchor = p.selected = f.name
    }

    drag (p: Panel, f: SFTPFile, event: MouseEvent): void {
        if (event.buttons === 1 && p.anchor && !this.locked) { this.range(p, f.name) }
    }

    private range (p: Panel, end: string): void {
        const a = p.files.findIndex(f => f.name === p.anchor)
        const b = p.files.findIndex(f => f.name === end)
        p.marked = new Set(p.files.slice(Math.max(0, Math.min(a,b)), Math.max(a,b)+1).map(f => f.name))
        p.selected = end
        p.cancelSize()
    }

    showMenu (p: Panel, f: SFTPFile, event: MouseEvent): void {
        event.preventDefault()
        if (this.locked || p.busy) { return }
        if (!p.marked.has(f.name)) { p.marked = new Set([f.name]); p.anchor = p.selected = f.name; p.cancelSize() }
        this.menu = { panel: p, x: event.clientX, y: event.clientY }
        this.view.detectChanges()
        const element = this.contextMenus.first.nativeElement
        this.menu.x = Math.max(0, Math.min(event.clientX, window.innerWidth - element.offsetWidth - 4))
        this.menu.y = Math.max(0, Math.min(event.clientY, window.innerHeight - element.offsetHeight - 4))
        element.querySelector('button')?.focus()

    }

    unavailable (p: Panel, kind: string): boolean {
        return this.locked || p.busy || !p.sftp || !p.marked.size || (kind === 'rename' && p.marked.size !== 1)
            || (['copy','move'].includes(kind) && !this.panels[1-this.panels.indexOf(p)].sftp)
    }

    choose (p: Panel, kind: string): void {
        this.menu = null
        if (this.unavailable(p, kind) || !p.sftp) { return }
        if (kind === 'path') {
            const base = p.profileId && !p.directory.startsWith('/') ? directoryPath('~', p.directory) : p.directory
            const paths = p.files.filter(f => p.marked.has(f.name)).map(f => child(base, f.name))
            if (paths.length) {
                this.platform.setClipboard({ text: paths.join('\n') })
                this.transferStatus = t('pathsCopiedToClipboard') + paths.length
            }
            return
        }
        if (kind === 'rename' || kind === 'delete') {
            this.pending = { panel: p, kind, names: [...p.marked], name: [...p.marked][0], directory: p.directory, access: p.sftp }
        } else { void this.action(p, kind) }
    }

    newFolder (p: Panel, kind: 'mkdir' | 'file' = 'mkdir'): void {
        if (!p.sftp || p.busy || this.locked) { return }
        this.pending = { panel: p, kind, names: [], name: '', directory: p.directory, access: p.sftp }
    }

    async confirmAction (): Promise<void> {
        const d = this.pending
        this.pending = null
        if (!d || d.panel.directory !== d.directory || d.access !== d.panel.sftp) { return }
        const p = d.panel
        this.working = true
        try {
            if (d.kind === 'file') {
                const target = child(d.directory, d.name)
                if ((await d.access.readdir(d.directory)).some(e => e.name === d.name)) { throw new Error(t('nameAlreadyInUse')) }
                const stage = child(d.directory, '.felwood-bridge-' + crypto.randomUUID())
                await d.access.mkdir(stage)
                const temp = child(stage, 'empty')
                let staged = false
                try {
                    const handle = await d.access.open(temp, 10)
                    staged = true
                    await handle.close()
                    await d.access.rename(temp, target)
                    staged = false
                } finally {
                    if (staged) { await d.access.unlink(temp) }
                    await d.access.rmdir(stage)
                }
                this.transferStatus = t('createdFile') + d.name
            } else if (d.kind === 'mkdir') {
                await d.access.mkdir(child(d.directory, d.name))
                this.transferStatus = t('createdFolder') + d.name
            } else if (d.kind === 'rename') {
                const from = child(d.directory, d.names[0])
                const to = child(d.directory, d.name)
                if ((await d.access.readdir(d.directory)).some(f => f.name === d.name)) { throw new Error(t('nameAlreadyInUse')) }
                if (d.access === localFiles) { await renameLocal(from, to) } else { await d.access.rename(from, to) }
            } else if (d.kind === 'delete') {
                const client = p.tab?.sshSession?.ssh
                if (p.profileId && !client) { throw new Error(t('sshConnectionClosed')) }
                await removeEntries(d.access, d.directory, d.names, client)

            }
        } catch (error) { this.transferStatus = String(error) }
        finally { this.invalidateListings(); await this.refresh(p); this.working = false; this.job = undefined }
    }

    private async removeSnapshot (access: FileAccess, snapshot: Awaited<ReturnType<typeof inventory>>): Promise<void> {
        for (const {path,file} of snapshot.reverse()) {
            if (file.isDirectory && !file.isSymlink) { await access.rmdir(path) } else { await access.unlink(path) }
        }
    }

    private invalidateListings (): void {
        for (const panel of this.connections.flat()) { panel.listings.clear() }
    }

    async refresh (p: Panel): Promise<void> {
        const access = p.sftp
        const directory = p.directory
        if (!access) { return }
        try {
            const entries = await access.readdir(directory)
            if (access === p.sftp && directory === p.directory) { p.rememberListing(directory, entries); p.files = entries; p.status = '' }
        } catch (error) { p.status = String(error) }
    }

    async folderSize (p: Panel, file: SFTPFile): Promise<void> {
        const sizes = p.folderSizes
        if (!p.sftp || sizes.get(file.name) === '…') { return }
        sizes.set(file.name, '…')
        try {
            const tree = await inventory(p.sftp, p.directory, [file], () => {
                if (sizes !== p.folderSizes) { throw new Error(t('canceled')) }
            })
            const total = tree.reduce((n, item) => n + (item.file.isDirectory ? 0 : item.file.size), 0)
            sizes.set(file.name, formatSize(total))
        } catch (error) {
            sizes.delete(file.name)
            if (sizes === p.folderSizes) { p.status = String(error) }
        }
    }

    async measure (p: Panel): Promise<void> {
        if (!p.sftp) { return }
        const version = ++p.sizeVersion
        p.weight = t('calculating')
        try {
            const entries = p.files.filter(f => !p.marked.size || p.marked.has(f.name))
            const tree = await inventory(p.sftp, p.directory, entries, () => {
                if (version !== p.sizeVersion) { throw new Error(t('canceled')) }
            })
            if (version === p.sizeVersion) {
                p.weight = formatSize(tree.reduce((n, item) => n + (item.file.isDirectory ? 0 : item.file.size), 0))
            }
        } catch (error) { if (version === p.sizeVersion) { p.weight = ''; p.status = String(error) } }
    }

    async action (p: Panel, kind: string): Promise<void> {
        if (this.unavailable(p, kind) || !p.sftp) { return }
        const access = p.sftp
        const directory = p.directory
        const index = this.panels.indexOf(p)
        const names = [...p.marked]
        const selected = p.files.filter(file => p.marked.has(file.name))
        const total = selected.some(file => file.isDirectory) ? undefined : selected.reduce((sum, file) => sum + file.size, 0)
        this.startTransfer(t('preparingTransfer'), total)
        let skipped = 0
        this.working = true
        let completed = 0
        try {
            for (const name of names) {
                const file = p.files.find(f => f.name === name)
                if (!file || !copyable(file)) { throw new Error(t('unsupportedItem') + name) }
                const check = () => { this.checkTransfer(); if (p.sftp !== access || directory !== p.directory) { throw new Error(t('connectionClosed')) } }
                check()
                const other = this.panels[1 - index]
                const target = kind === 'download' ? localFiles : other.sftp
                const destination = kind === 'download' ? directoryPath(homeDirectory(), 'Downloads') : other.directory
                if (!target) { throw new Error(t('connectionClosed')) }
                const entries: SFTPFile[] = await target.readdir(destination)
                const existing = entries.find(f => f.name === name)
                let output = name
                let replace: ((from: string, to: string) => Promise<void>) | undefined
                const sourceSession = p.tab?.sshSession
                const targetSession = kind === 'download' ? undefined : other.tab?.sshSession
                const sameHost = sourceSession?.profile.options.host === targetSession?.profile.options.host &&
                    (sourceSession?.profile.options.port ?? 22) === (targetSession?.profile.options.port ?? 22)
                const sourcePath = directoryPath(directory, name)
                const targetPath = directoryPath(destination, name)
                if (sameHost && file.isDirectory && (targetPath.startsWith(sourcePath + '/') || sourcePath.startsWith(targetPath + '/'))) {
                    throw new Error(t('sourceAndDestinationFoldersAreNested'))
                }
                if (existing) {
                    const samePath = sameHost && sourcePath === targetPath
                    const canReplace = !samePath && file.isDirectory === existing.isDirectory && copyable(existing)
                    check()
                    const choice = this.choices.get(canReplace) ?? await new Promise<string>(resolve => {
                        this.conflict = { path: child(destination, name), canReplace, directory: file.isDirectory && existing.isDirectory, all: false, resolve }
                        this.view.detectChanges()
                    })
                    this.conflict = undefined
                    check()
                    if (choice === 'cancel') { throw new Error(t('transferCanceled')) }
                    if (choice === 'skip') {
                        if (this.expectedBytes !== undefined) { this.expectedBytes -= file.size }
                        skipped++
                        continue
                    }
                    if (choice === 'rename') {
                        let suffix = 2
                        do { output = name + ' (' + suffix++ + ')' } while (entries.some(f => f.name === output))
                    } else if (choice === 'replace' && canReplace) {
                        const client = other.tab?.sshSession?.ssh
                        replace = target === localFiles ? renameLocal : async (from, to) => {
                            if (!client) { throw new Error(t('connectionClosed')) }
                            await runChecked(client, 'mv -fT -- ' + quote(from) + ' ' + quote(to))
                        }
                    }
                }
                check()
                if (kind === 'download') {
                    await copyEntry(access, directory, file, localFiles, destination, output, check, undefined, { progress: this.recordBytes, begin: (n, size, from, to) => this.beginRow(n, size, this.connectionName(p) + ':' + from + ' → ' + to), replace })
                } else {
                    const snapshot = kind === 'move' ? await inventory(access,directory,[file],check) : []
                    p.selected = name
                    if (await this.copySelected(index, output, undefined, replace) === undefined) { throw new Error(this.transferStatus) }
                    if (kind === 'move') {
                        check()
                        const live = (await access.readdir(directory)).find(entry => entry.name === name)
                        if (!live) { throw new Error(t('sourceChanged')) }
                        const current = await inventory(access,directory,[live],check)
                        const signature = (items: typeof current) => JSON.stringify(items.map(({path,file}) =>
                            [path,file.mode,file.size,+file.modified]).sort((a,b) => String(a[0]).localeCompare(String(b[0]))))
                        if (signature(snapshot) !== signature(current)) { throw new Error(t('sourceChangedCopyRetained')) }
                        check()
                        await this.removeSnapshot(access, snapshot)
                    }
                }
                this.finishRows(t('done'))
                completed++
            }
            this.transferStatus = this.completedStatus((kind === 'download' ? t('downloadedToDownloads') : t('processed')) + completed + (skipped ? t('skipped') + skipped : ''))
        } catch (error) { this.finishRows(this.job?.signal.aborted ? t('canceled') : t('error')); this.transferStatus = t('processedCount', {completed, total: names.length}) + '. ' + String(error) }
        finally { this.invalidateListings(); await this.refresh(p); this.working = false; this.job = undefined }
    }

    private endpoint (panel: Panel) {
        const session = panel.tab?.sshSession
        if (!session?.open) { throw new Error(t('sshConnectionClosed')) }
        return { alias: session.profile.name, host: session.profile.options.host,
            port: session.profile.options.port ?? 22, user: session.authUsername }
    }

    async copySelected (index: number, name?: string, archiveOverride?: boolean, replace?: (from: string, to: string) => Promise<void>): Promise<number | undefined> {
        const source = this.panels[index]
        const target = this.panels[1 - index]
        const file = source.files.find(entry => entry.name === source.selected)
        if (this.copying || !source.sftp || !target.sftp || !file) { return }
        const ownJob = !this.job
        if (ownJob) { this.startTransfer(t('copying'), file.isDirectory ? undefined : file.size) }
        this.copying = true
        this.transferStatus = t('copyingLabel') + file.name
        const from = source.sftp
        const to = target.sftp
        const check = () => {
            this.checkTransfer()
            if (source.sftp !== from || target.sftp !== to) { throw new Error(t('connectionClosed')) }
        }
        try {
            const remotePair = Boolean(source.profileId && target.profileId)
            const mode = !remotePair ? 'sftp' : archiveOverride === undefined ? this.mode : (archiveOverride ? 'tar' : 'sftp')
            const plan = file.isDirectory && mode === 'auto'
                ? await inspectTree(from, source.directory, file, target.directory, name ?? file.name, check)
                : undefined
            check()
            const archive = !replace && file.isDirectory && (mode === 'tar' || (plan !== undefined && preferArchive(plan)))
            const method = archive ? 'tar' : 'SFTP'
            this.transferStatus = t('copyingVia') + method
            let bytes: number
            if (archive) {
                this.beginRow(file.name + ' (tar)', 0, this.connectionName(source) + ' → ' + this.connectionName(target))
                if (!this.isDirectory(source)) { throw new Error(t('chooseAFolder')) }
                const output = name ?? file.name
                if (!output || output === '.' || output === '..' || output.includes('/')) { throw new Error(t('invalidName')) }
                if ((await to.readdir(target.directory)).some(f => f.name === output)) { throw new Error(t('destinationAlreadyExists')) }
                const token = '.felwood-bridge-' + crypto.randomUUID()
                const staging = target.directory + '/' + token
                const endpoints = [this.endpoint(source), this.endpoint(target)]
                const controller = this.job!
                const subscriptions = [from, to].map(session => session.closed$?.subscribe(() => controller.abort()))
                try {
                    await to.mkdir(staging)
                    try {
                        bytes = await transferArchive(endpoints[0], endpoints[1], source.directory + '/' + file.name,
                            staging, token, controller.signal, this.recordBytes)
                        check()
                        await to.rename(staging, target.directory + '/' + output)
                    } catch (error) {
                        throw new Error(String(error) + t('workingFolderAtDestination') + staging)
                    }
                } finally {
                    subscriptions.forEach(subscription => subscription?.unsubscribe())
                }
            } else {
                bytes = await copyEntry(from, source.directory, file, to, target.directory, name ?? file.name, check, plan, { progress: this.recordBytes, begin: (n, size, from, to) => this.beginRow(n, size, this.connectionName(source) + ':' + from + ' → ' + this.connectionName(target) + ':' + to), replace })
            }
            this.transferStatus = (archive ? t('archiveBytesTransferred') : (remotePair ? t('bytesCopiedViaSftp') : t('bytesCopied'))) + bytes
            const entries = await to.readdir(target.directory)
            this.invalidateListings()
            if (target.sftp === to) { target.rememberListing(target.directory, entries); target.files = entries }
            if (ownJob) { this.transferStatus = this.completedStatus(this.transferStatus) }
            return bytes
        } catch (error) {
            this.transferStatus = error instanceof Error ? error.message : String(error)
            return undefined
        } finally {
            this.copying = false
            if (ownJob) { this.job = undefined }
        }
    }

    override destroy (skipDestroyedEvent = false): void {
        clearTimeout(this.editTimer)
        for (const doc of this.edited) { doc.stop() }
        this.edited.length = 0
        this.cancelTransfer()
        for (const panel of this.connections.flat()) { panel.reset() }
        super.destroy(skipDestroyedEvent)
    }
}

@Injectable()
class BridgeRecovery extends TabRecoveryProvider<BridgeTab> {
    async applicableTo (token: RecoveryToken) {
        return token.type === bridgeRecoveryType
    }

    async recover () {
        return { type: BridgeTab }
    }
}

@Injectable()
class BridgeButton extends ToolbarButtonProvider {
    constructor (@Inject(AppService) private application: AppService) { super() }

    provide () {
        return [{ title: 'Felwood Bridge', icon: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 4h20v16H2zm2 2v12h7V6zm9 0v12h7V6z"/></svg>',
            click: () => this.application.openNewTab({ type: BridgeTab }) }]
    }
}

@NgModule({
    imports: [CommonModule], declarations: [BridgeTab],
    providers: [
        { provide: ToolbarButtonProvider, useClass: BridgeButton, multi: true },
        { provide: TabRecoveryProvider, useClass: BridgeRecovery, multi: true },
    ],
})
export default class BridgeModule {}
