"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BridgeTab = void 0;
const language_1 = require("./language");
const remote_command_1 = require("./remote-command");
const remote_listing_1 = require("./remote-listing");
const permissions_1 = require("./permissions");
const edited_file_1 = require("./edited-file");
const remove_1 = require("./remove");
const panel_view_1 = require("./panel-view");
const files_1 = require("./files");
const local_1 = require("./local");
const archive_1 = require("./archive");
const common_1 = require("@angular/common");
const core_1 = require("@angular/core");
const tabby_core_1 = require("tabby-core");
const copy_1 = require("./copy");
const tabby_ssh_1 = require("tabby-ssh");
class Panel {
    constructor() {
        this.id = ++Panel.nextId;
        this.profileId = '';
        this.prefix = '';
        this.lastTyped = 0;
        this.selected = '';
        this.directory = (0, local_1.homeDirectory)();
        this.draft = this.directory;
        this.suggestions = [];
        this.activeSuggestion = -1;
        this.revision = 0;
        this.status = (0, language_1.t)('chooseAFolder');
        this.marked = new Set();
        this.anchor = '';
        this.history = [];
        this.folderSizes = new Map();
        this.weight = '';
        this.sizeVersion = 0;
        this.key = 'name';
        this.direction = 1;
        this.fileCount = 0;
        this.listings = new Map();
        this.rows = [];
        this.consoleOpen = false;
        this.consoleHeight = 180;
        this.generation = 0;
        this.opening = '';
        this.busy = false;
    }
    edit(value) {
        this.draft = value;
        this.revision++;
        this.suggestions = [];
        this.activeSuggestion = -1;
    }
    rememberListing(directory, entries) {
        if (entries.length > 5000) {
            return;
        }
        this.listings.delete(directory);
        if (this.listings.size >= 12) {
            this.listings.delete(this.listings.keys().next().value);
        }
        this.listings.set(directory, { time: Date.now(), entries });
    }
    get files() { return this.rows; }
    set files(value) {
        this.folderSizes = new Map();
        this.rows = (0, files_1.orderFiles)(value, this.key, this.direction);
        this.fileCount = this.rows.filter(f => !f.isDirectory).length;
        this.marked = new Set(this.rows.filter(f => this.marked.has(f.name)).map(f => f.name));
        this.cancelSize();
    }
    cancelSize() { this.sizeVersion++; this.weight = ''; }
    sort(key) {
        this.direction = this.key === key ? -this.direction : 1;
        this.key = key;
        this.rows = (0, files_1.orderFiles)(this.rows, key, this.direction);
    }
    get tab() { return this.terminal?.instance; }
    reset() {
        this.prefix = '';
        this.listings.clear();
        this.history = [];
        this.generation++;
        this.edit(this.directory);
        const terminal = this.terminal;
        this.consoleOpen = false;
        this.localTerminal?.destroy();
        this.localTerminal = undefined;
        this.terminal = undefined;
        this.sftp = undefined;
        this.selected = '';
        this.files = [];
        this.busy = false;
        this.opening = '';
        this.status = (0, language_1.t)('disconnected');
        terminal?.destroy();
    }
}
Panel.nextId = 0;
const bridgeRecoveryType = 'tabby-felwood-bridge';
let BridgeTab = class BridgeTab extends tabby_core_1.BaseTabComponent {
    async getRecoveryToken() {
        return { type: bridgeRecoveryType };
    }
    tabColor(panel) {
        return this.profiles.find(profile => profile.id === panel.profileId)?.color ?? undefined;
    }
    startTabDrag(panel, event) {
        if (this.locked || !event.dataTransfer) {
            event.preventDefault();
            return;
        }
        this.draggingTab = panel;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(panel.id));
    }
    dropTab(side, target, event) {
        event.preventDefault();
        const group = this.connections[side];
        const from = this.draggingTab ? group.indexOf(this.draggingTab) : -1;
        const to = group.indexOf(target);
        if (!this.locked && from >= 0 && to >= 0) {
            group.splice(to, 0, group.splice(from, 1)[0]);
        }
        this.draggingTab = undefined;
    }
    openTabMenu(side, panel, event) {
        event.preventDefault();
        if (this.locked || panel.busy) {
            return;
        }
        this.menu = null;
        this.tabMenu = { side, panel, x: Math.max(0, Math.min(event.clientX, innerWidth - 200)),
            y: Math.max(0, Math.min(event.clientY, innerHeight - 44)) };
    }
    async toggleConsole(panel) {
        if (!panel.sftp || panel.busy) {
            return;
        }
        panel.consoleOpen = !panel.consoleOpen;
        if (!panel.consoleOpen) {
            const terminal = panel.tab ?? panel.localTerminal?.instance;
            terminal?.emitBlurred();
            this.focusList(panel);
            return;
        }
        const generation = panel.generation;
        try {
            if (!panel.profileId && !panel.localTerminal) {
                const params = await this.profilesService.newTabParametersForProfile({
                    id: 'local:default', type: 'local', name: this.connectionName(panel), options: { cwd: panel.directory },
                });
                if (!params || panel.generation !== generation || !panel.consoleOpen || panel.localTerminal) {
                    return;
                }
                const terminal = this.terminalHost(panel).createComponent(params.type);
                this.fitTerminalHost(terminal.location.nativeElement);
                panel.localTerminal = terminal;
                Object.assign(terminal.instance, params.inputs);
                terminal.changeDetectorRef.detectChanges();
            }
            this.view.detectChanges();
            const terminal = panel.tab ?? panel.localTerminal?.instance;
            terminal?.emitFocused();
        }
        catch (error) {
            if (generation === panel.generation) {
                panel.consoleOpen = false;
                panel.status = String(error);
            }
        }
    }
    fitTerminalHost(element) {
        // Angular создаёт компонент Tabby вне области стилей родительского шаблона.
        Object.assign(element.style, { position: 'absolute', inset: '0', height: '100%', minHeight: '0', overflow: 'hidden', boxSizing: 'border-box' });
    }
    terminalHost(panel) {
        return this.terminalHosts.find(container => container.element.nativeElement.parentElement.dataset.panel === String(panel.id));
    }
    resizeConsole(panel, event) {
        if (event.button !== 0) {
            return;
        }
        const grip = event.currentTarget;
        const area = grip.parentElement.parentElement;
        const start = grip.parentElement.offsetHeight;
        const origin = event.clientY;
        grip.setPointerCapture(event.pointerId);
        const move = (next) => {
            panel.consoleHeight = Math.max(60, Math.min(area.clientHeight * 0.8, start + origin - next.clientY));
        };
        const finish = () => {
            grip.removeEventListener('pointermove', move);
            grip.removeEventListener('lostpointercapture', finish);
        };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('lostpointercapture', finish);
        event.preventDefault();
    }
    focusList(panel) {
        this.fileLists.find(list => list.nativeElement.dataset.panel === String(panel.id))
            ?.nativeElement.focus({ preventScroll: true });
    }
    activate(side, panel) {
        if (this.locked) {
            return;
        }
        this.activeSide = side;
        this.panels[side] = panel;
        this.menu = null;
        this.view.detectChanges();
        this.focusList(panel);
    }
    closeConnection(side, panel) {
        if (this.locked) {
            return;
        }
        const group = this.connections[side];
        const index = group.indexOf(panel);
        panel.reset();
        group.splice(index, 1);
        if (!group.length) {
            group.push(new Panel());
        }
        if (this.panels[side] === panel) {
            this.activate(side, group[Math.max(0, index - 1)]);
        }
    }
    shortcutIndex(event) {
        if (event.isComposing || event.shiftKey || event.metaKey || event.altKey ||
            !(event.getModifierState('Fn') || event.ctrlKey)) {
            return -1;
        }
        return /^Digit[1-9]$/.test(event.code) ? Number(event.code.slice(-1)) - 1 : -1;
    }
    connectionKey(side, event) {
        const panel = this.connections[side][this.shortcutIndex(event)];
        if (!panel || this.locked || this.menu || this.selector.active || this.editPrompt) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        this.activate(side, panel);
    }
    get autoUpload() {
        return localStorage.getItem('felwood-bridge.autoUpload') !== 'false';
    }
    setAutoUpload(enabled) {
        localStorage.setItem('felwood-bridge.autoUpload', String(enabled));
        this.processSavedEdits();
    }
    processSavedEdits() {
        clearTimeout(this.editTimer);
        if (!this.autoUpload) {
            return;
        }
        const doc = this.edited.find(item => !item.busy && !item.error &&
            item.current !== item.baseline && item.current !== item.acknowledged);
        if (!doc) {
            return;
        }
        if (this.locked) {
            this.editTimer = setTimeout(() => this.processSavedEdits(), 300);
            return;
        }
        void this.uploadEdit(doc);
    }
    get editPrompt() {
        return this.edited.find(doc => doc.error || (!this.autoUpload &&
            (doc.busy || (doc.current !== doc.baseline && doc.current !== doc.acknowledged))));
    }
    constructor(injector, profilesService, zone, platform, view, selector) {
        super(injector);
        this.profilesService = profilesService;
        this.zone = zone;
        this.platform = platform;
        this.view = view;
        this.selector = selector;
        this.mode = 'auto';
        this.edited = [];
        this.panels = [new Panel(), new Panel()];
        this.activeSide = 0;
        this.connections = this.panels.map(panel => [panel]);
        this.profiles = [];
        this.t = language_1.t;
        this.copyable = copy_1.copyable;
        this.copying = false;
        this.transferStatus = '';
        this.menuOpen = false;
        this.rows = [];
        this.lastPaint = 0;
        this.choices = new Map();
        this.transferredBytes = 0;
        this.recordBytes = (delta) => {
            this.transferredBytes += delta;
            if (this.rows[0]) {
                this.rows[0].bytes += delta;
            }
            if (Date.now() - this.lastPaint >= 100) {
                this.lastPaint = Date.now();
                this.view.detectChanges();
            }
        };
        this.checkTransfer = () => {
            if (this.job?.signal.aborted) {
                throw new Error((0, language_1.t)('transferCanceled'));
            }
        };
        this.columns = files_1.columns;
        this.formatSize = files_1.formatSize;
        this.permissions = files_1.permissions;
        this.actions = [
            { id: 'copy', label: (0, language_1.t)('copy'), keys: ['F5'] },
            { id: 'move', label: (0, language_1.t)('move'), keys: ['F6'] },
            { id: 'path', label: (0, language_1.t)('copyPath'), keys: ['⌥⌘C'] },
            { id: 'download', label: (0, language_1.t)('downloadToMac'), keys: ['⇧F5'] },
            { id: 'rename', label: (0, language_1.t)('rename'), keys: ['F2', '⇧F6'] },
            { id: 'delete', label: (0, language_1.t)('delete'), keys: ['F8'] },
        ];
        this.menu = null;
        this.pending = null;
        this.working = false;
        this.rights = null;
        this.setTitle('Felwood Bridge');
    }
    async ngOnInit() { await this.loadProfiles(); }
    async loadProfiles() {
        this.profiles = (await this.profilesService.getProfiles()).filter(p => p.type === 'ssh' && !p.isTemplate && p.id);
    }
    connectionName(panel) {
        return this.profiles.find(profile => profile.id === panel.profileId)?.name ?? (0, language_1.t)('myComputer');
    }
    recentBridgeIds() {
        try {
            const ids = JSON.parse(localStorage.getItem('felwood-bridge.recentProfiles') ?? '[]');
            return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : [];
        }
        catch {
            return [];
        }
    }
    async chooseConnection(panel, add = false) {
        if (this.locked || this.selector.active) {
            return;
        }
        await this.loadProfiles();
        const options = this.profiles.map(profile => ({
            ...this.profilesService.selectorOptionForProfile(profile),
            result: profile.id,
        }));
        const byId = new Map(options.map(option => [option.result, option]));
        const recentIds = new Set([...this.recentBridgeIds(), ...this.profilesService.getRecentProfiles().map(p => p.id)]);
        const recent = [...recentIds].map(id => id && byId.get(id)).filter((p) => !!p)
            .slice(0, this.config.store.terminal.showRecentProfiles);
        const choices = [
            { name: (0, language_1.t)('myComputer'), result: '', icon: 'fas fa-desktop', weight: -recent.length - 1 },
            ...recent.map((option, i) => ({ ...option, group: (0, language_1.t)('recent'), weight: i - recent.length })),
            ...options,
        ];
        let id;
        try {
            id = await this.zone.run(() => this.selector.show((0, language_1.t)('chooseAConnection'), choices));
        }
        catch {
            return;
        }
        const side = this.panels.indexOf(panel);
        if (typeof id !== 'string' || side < 0 || this.locked) {
            return;
        }
        const oppositeDirectory = this.panels[1 - side].directory;
        if (add) {
            panel = new Panel();
            this.connections[side].push(panel);
            this.activate(side, panel);
        }
        await this.selectConnection(panel, id, oppositeDirectory);
    }
    async selectConnection(panel, id, oppositeDirectory = this.panels[1 - this.panels.indexOf(panel)]?.directory) {
        panel.reset();
        panel.profileId = id;
        panel.directory = id ? '/' : (0, local_1.homeDirectory)();
        panel.edit(panel.directory);
        const initial = oppositeDirectory || panel.directory;
        await this.connect(panel, initial, true);
    }
    resolvePath(panel, input) {
        if (input === '~' || input.startsWith('~/')) {
            return (0, local_1.directoryPath)(panel.profileId ? '.' : (0, local_1.homeDirectory)(), input.slice(2));
        }
        if (input === panel.directory || (!panel.directory.startsWith('/') && input.startsWith(panel.directory + '/'))) {
            return (0, local_1.directoryPath)('.', input);
        }
        return (0, local_1.directoryPath)(panel.directory, input);
    }
    async openDirectory(panel, requested, remember = true) {
        if (this.copying || panel.busy) {
            return;
        }
        const directory = requested ?? this.resolvePath(panel, panel.draft);
        const access = panel.sftp;
        if (!access) {
            await this.connect(panel, directory);
            return;
        }
        const generation = panel.generation;
        panel.busy = true;
        panel.edit(panel.draft);
        try {
            const saved = panel.listings.get(directory);
            const cached = saved && Date.now() - saved.time < 10000 ? saved.entries : undefined;
            if (!cached) {
                panel.opening = directory;
                this.view.detectChanges();
            }
            const entries = cached ?? await access.readdir(directory);
            if (panel.generation !== generation) {
                return;
            }
            if (!cached) {
                panel.rememberListing(directory, entries);
            }
            if (remember && panel.directory !== directory) {
                panel.history.push(panel.directory);
            }
            panel.prefix = '';
            panel.marked.clear();
            panel.directory = directory;
            panel.edit(directory);
            panel.selected = '';
            panel.files = entries;
            panel.status = '';
        }
        catch (error) {
            if (panel.generation === generation) {
                panel.status = (0, language_1.t)('couldNotOpenFolder') + String(error);
            }
        }
        finally {
            if (panel.generation === generation) {
                panel.busy = false;
                panel.opening = '';
                this.view.detectChanges();
            }
        }
    }
    switchPanel(index, event) {
        if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) {
            this.focusList(this.panels[1 - index]);
        }
    }
    async pathKey(panel, event) {
        if (this.shortcutIndex(event) >= 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) {
            return;
        }
        const options = panel.suggestions;
        if (event.key === 'Enter') {
            event.preventDefault();
            if (panel.activeSuggestion >= 0) {
                panel.edit(options[panel.activeSuggestion]);
            }
            else {
                await this.openDirectory(panel);
            }
            return;
        }
        if (event.key === 'Escape') {
            panel.edit(panel.draft);
            return;
        }
        if (options.length && ['Tab', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
            event.preventDefault();
            const step = event.key === 'ArrowUp' ? -1 : 1;
            panel.activeSuggestion = panel.activeSuggestion < 0 && step < 0 ? options.length - 1
                : (panel.activeSuggestion + step + options.length) % options.length;
            return;
        }
        if (event.key !== 'Tab' || event.shiftKey) {
            return;
        }
        event.preventDefault();
        const input = panel.draft;
        if (!panel.sftp && panel.profileId) {
            await this.connect(panel);
            if (!panel.sftp) {
                return;
            }
            panel.edit(input);
        }
        const access = panel.sftp ?? local_1.localFiles;
        const revision = ++panel.revision;
        const slash = input.lastIndexOf('/') + 1;
        const parent = input.slice(0, slash);
        const prefix = input.slice(slash);
        try {
            const entries = await access.readdir(this.resolvePath(panel, parent));
            if (revision !== panel.revision) {
                return;
            }
            const matches = entries.filter(f => f.isDirectory && f.name !== '.' && f.name !== '..'
                && f.name.startsWith(prefix)).map(f => parent + f.name + '/').sort();
            if (!matches.length) {
                panel.edit(input);
                panel.status = (0, language_1.t)('noMatchingFolders');
                return;
            }
            let common = matches[0];
            for (const match of matches.slice(1)) {
                while (!match.startsWith(common)) {
                    common = common.slice(0, -1);
                }
            }
            panel.edit(common);
            if (matches.length > 1) {
                panel.suggestions = matches;
            }
        }
        catch (error) {
            if (panel.revision === revision) {
                panel.status = (0, language_1.t)('couldNotReadFolder') + String(error);
            }
        }
    }
    async connect(panel, requested = panel.directory, initial = false) {
        const profile = this.profiles.find(p => p.id === panel.profileId);
        if (panel.busy || panel.sftp || panel.tab) {
            return;
        }
        const generation = ++panel.generation;
        panel.busy = true;
        panel.status = (0, language_1.t)('connectingViaSsh');
        try {
            if (!panel.profileId) {
                let directory = (0, local_1.directoryPath)((0, local_1.homeDirectory)(), requested || '.');
                let entries;
                try {
                    entries = await local_1.localFiles.readdir(directory);
                }
                catch (error) {
                    if (!initial || directory === (0, local_1.homeDirectory)()) {
                        throw error;
                    }
                    directory = (0, local_1.homeDirectory)();
                    entries = await local_1.localFiles.readdir(directory);
                }
                if (generation !== panel.generation) {
                    return;
                }
                panel.directory = directory;
                panel.edit(directory);
                panel.rememberListing(directory, entries);
                panel.files = entries;
                panel.sftp = local_1.localFiles;
                panel.status = initial && directory !== (0, local_1.directoryPath)((0, local_1.homeDirectory)(), requested) ? (0, language_1.t)('openedHomeFolder') : '';
                return;
            }
            if (!profile) {
                throw new Error((0, language_1.t)('profileNotFound'));
            }
            const host = this.terminalHost(panel);
            const terminal = host.createComponent(tabby_ssh_1.SSHTabComponent);
            this.fitTerminalHost(terminal.location.nativeElement);
            panel.terminal = terminal;
            const tab = terminal.instance;
            tab.profile = this.profilesService.getConfigProxyForProfile({
                ...profile, behaviorOnSessionEnd: 'keep',
                options: { ...profile.options, reuseSession: false, agentForward: false,
                    forwardedPorts: [], scripts: [], cwd: null, rememberCwd: false },
            });
            this.view.detectChanges();
            terminal.changeDetectorRef.detectChanges();
            tab.emitFocused();
            const deadline = Date.now() + 90000;
            while (!tab.sshSession?.open) {
                if (generation !== panel.generation) {
                    return;
                }
                if (Date.now() >= deadline) {
                    throw new Error((0, language_1.t)('loginTimedOut'));
                }
                await new Promise(resolve => setTimeout(resolve, 200));
            }
            if (this.connections.flat().some(other => other !== panel && other.tab?.sshSession === tab.sshSession)) {
                throw new Error((0, language_1.t)('tabbyReusedTheSshConnection'));
            }
            const sftp = (0, remote_listing_1.withOwners)(await tab.sshSession.openSFTP(), tab.sshSession.ssh);
            if (generation !== panel.generation) {
                return;
            }
            panel.sftp = sftp;
            sftp.closed$.subscribe(() => {
                if (panel.sftp === sftp) {
                    panel.reset();
                }
            });
            const preferred = requested || '/';
            const candidates = initial ? [preferred, '/', '.'] : preferred === '/' ? ['/', '.'] : [preferred];
            const paths = [...new Set(candidates)];
            for (const directory of paths) {
                if (generation !== panel.generation) {
                    return;
                }
                let entries;
                try {
                    entries = await sftp.readdir(directory);
                }
                catch (error) {
                    if (directory === paths[paths.length - 1]) {
                        throw error;
                    }
                    continue;
                }
                if (generation !== panel.generation) {
                    return;
                }
                panel.directory = directory;
                const display = directory === '.' ? '~' : directory;
                panel.edit(display);
                panel.rememberListing(directory, entries);
                panel.files = entries;
                panel.status = directory === preferred ? '' : (0, language_1.t)('folderFallback', { requested: preferred, opened: display });
                break;
            }
            const limit = this.config.store.terminal.showRecentProfiles;
            const ids = [panel.profileId, ...this.recentBridgeIds().filter(id => id !== panel.profileId)];
            localStorage.setItem('felwood-bridge.recentProfiles', JSON.stringify(ids.slice(0, limit)));
            tab.emitBlurred();
        }
        catch (error) {
            if (generation === panel.generation) {
                panel.reset();
                panel.status = (0, language_1.t)('connectionError') + (error instanceof Error ? error.message : String(error));
            }
        }
        finally {
            if (generation === panel.generation) {
                panel.busy = false;
            }
        }
    }
    beginRow(name, size, route) {
        const previous = this.rows[0];
        if (previous?.state === (0, language_1.t)('transferring')) {
            previous.state = (0, language_1.t)('done');
        }
        this.rows.unshift({ name, route, size, bytes: 0, state: (0, language_1.t)('transferring') });
        this.rows.length = Math.min(this.rows.length, 4);
    }
    finishRows(state) {
        if (this.rows[0]?.state === (0, language_1.t)('transferring')) {
            this.rows[0].state = state;
        }
    }
    completedStatus(message) {
        return message + ' · ' + new Date().toLocaleTimeString(language_1.locale, { hour12: false });
    }
    startTransfer(message, expectedBytes) {
        this.job = new AbortController();
        this.transferStatus = message;
        this.transferredBytes = 0;
        this.expectedBytes = expectedBytes;
        this.choices.clear();
    }
    cancelTransfer() {
        this.job?.abort();
        this.conflict?.resolve('cancel');
    }
    chooseConflict(choice) {
        const prompt = this.conflict;
        if (!prompt) {
            return;
        }
        if (prompt.all && choice !== 'cancel') {
            this.choices.set(prompt.canReplace, choice);
        }
        prompt.resolve(choice);
    }
    isDirectory(panel) {
        return panel.files.some(f => f.name === panel.selected && f.isDirectory && !f.isSymlink);
    }
    editPermissions(p, file) {
        if (this.locked || p.busy || !p.sftp || file.isSymlink) {
            return;
        }
        this.rights = { draft: new permissions_1.PermissionDraft(file.name, (0, files_1.permissions)(file)), panel: p,
            directory: p.directory, access: p.sftp };
    }
    async savePermissions() {
        const edit = this.rights;
        if (!edit || edit.draft.saving || !edit.draft.valid) {
            return;
        }
        const { draft, panel, directory, access } = edit;
        draft.saving = true;
        draft.error = '';
        try {
            if (panel.sftp !== access || panel.directory !== directory) {
                throw new Error((0, language_1.t)('connectionOrPathChanged'));
            }
            const current = (await access.readdir(directory)).find(f => f.name === draft.name);
            if (!current || current.isSymlink) {
                throw new Error((0, language_1.t)('itemIsMissingOrIsASymbolicLink'));
            }
            const mode = parseInt(draft.code, 8);
            (0, copy_1.child)(directory, draft.name);
            await (0, remote_listing_1.changeMode)(access, panel.tab?.sshSession?.ssh, directory, draft.name, mode);
            this.invalidateListings();
            await this.refresh(panel);
            const updated = panel.files.find(f => f.name === draft.name);
            if (!updated || (updated.mode & 0o7777) !== mode) {
                throw new Error((0, language_1.t)('theFilesystemDidNotConfirmTheNewPermissions'));
            }
            this.rights = null;
            this.transferStatus = (0, language_1.t)('permissionsSaved') + draft.name + ' · ' + (0, files_1.permissions)(updated);
        }
        catch (error) {
            const message = String(error);
            draft.error = /permission|denied|not permitted|EACCES|EPERM/i.test(message)
                ? (0, language_1.t)('permissionDeniedWhenChangingTheMode') + message : (0, language_1.t)('couldNotChangePermissions') + message;
        }
        finally {
            draft.saving = false;
        }
    }
    get locked() { return !!this.job || this.working || this.copying || !!this.pending || !!this.rights; }
    async reconnect(p) {
        const path = this.resolvePath(p, p.draft);
        p.reset();
        await this.connect(p, path);
    }
    async navigate(p, path) {
        if (!this.locked) {
            await this.openDirectory(p, (0, local_1.directoryPath)(p.directory, path));
        }
    }
    fileName(_index, file) { return file.name; }
    crumbPath(_index, crumb) { return crumb.path; }
    crumbs(p) {
        const absolute = p.directory.startsWith('/');
        let path = absolute ? '/' : '.';
        const result = [{ label: absolute ? '/' : '~', path }];
        for (const part of p.directory.split('/').filter(n => n && n !== '.')) {
            path = (0, local_1.directoryPath)(path, part);
            result.push({ label: part, path });
        }
        return result;
    }
    listKey(p, e) {
        if (this.shortcutIndex(e) >= 0 || this.locked || p.busy || e.isComposing) {
            return;
        }
        const key = e.code === 'KeyC' ? 'C' : e.key;
        const shortcut = (e.ctrlKey ? '⌃' : '') + (e.shiftKey ? '⇧' : '') +
            (e.altKey ? '⌥' : '') + (e.metaKey ? '⌘' : '') + key;
        const action = this.actions.find(item => item.keys.includes(shortcut));
        if (action) {
            e.preventDefault();
            e.stopPropagation();
            if (!e.repeat) {
                this.choose(p, action.id);
            }
            return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey) {
            return;
        }
        if (e.key === 'Backspace') {
            e.preventDefault();
            p.prefix = '';
            void this.navigate(p, '..');
            return;
        }
        const index = p.files.findIndex(f => f.name === p.selected);
        if (!e.shiftKey && (e.key === 'F4' || e.key === 'F7')) {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'F7') {
                this.newFolder(p);
            }
            else if (index >= 0 && !p.files[index].isDirectory) {
                void this.openItem(p, p.files[index]);
            }
            return;
        }
        if (e.key === 'Enter' && index >= 0) {
            e.preventDefault();
            void this.openItem(p, p.files[index]);
            return;
        }
        let next;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            next = p.files[Math.max(0, Math.min(p.files.length - 1, index + step))];
        }
        else if (e.key === 'Tab' && !e.shiftKey && p.prefix) {
            const matches = p.files.filter(f => f.name.toLocaleLowerCase().startsWith(p.prefix));
            if (matches.length < 2) {
                return;
            }
            e.preventDefault();
            const pos = matches.findIndex(f => f.name === p.selected);
            next = matches[(pos + 1) % matches.length];
        }
        else if (e.key.length === 1) {
            e.preventDefault();
            const now = Date.now();
            p.prefix = (now - p.lastTyped > 1200 ? '' : p.prefix) + e.key.toLocaleLowerCase();
            p.lastTyped = now;
            next = p.files.find(f => f.name.toLocaleLowerCase().startsWith(p.prefix));
        }
        else if (e.key === 'Escape') {
            p.prefix = '';
        }
        if (next) {
            p.marked = new Set([next.name]);
            p.anchor = p.selected = next.name;
            p.cancelSize();
            const row = e.currentTarget.querySelectorAll('tbody tr[data-file]')[p.files.indexOf(next)];
            row?.scrollIntoView({ block: 'nearest' });
        }
    }
    async back(p) {
        const path = p.history[p.history.length - 1];
        if (path === undefined || this.locked) {
            return;
        }
        await this.openDirectory(p, path, false);
        if (p.directory === path) {
            p.history.pop();
        }
    }
    async openItem(p, f) {
        if (!p.sftp || this.locked || !(0, copy_1.copyable)(f)) {
            return;
        }
        if (f.isDirectory) {
            await this.navigate(p, f.name);
            return;
        }
        try {
            const source = p.sftp;
            let path = (0, copy_1.child)(p.directory, f.name);
            if (p.profileId) {
                const directory = p.directory;
                const session = p.tab?.sshSession;
                if (!session?.open) {
                    throw new Error((0, language_1.t)('sshConnectionClosed'));
                }
                const local = await (0, local_1.editorDirectory)();
                await (0, copy_1.copyEntry)(source, directory, f, local_1.localFiles, local, f.name, () => {
                    if (source !== p.sftp) {
                        throw new Error((0, language_1.t)('connectionClosed'));
                    }
                });
                path = (0, copy_1.child)(local, f.name);
                const baseline = await (0, edited_file_1.digest)(path);
                if (p.sftp !== source) {
                    throw new Error((0, language_1.t)('connectionClosed'));
                }
                const doc = {
                    file: path, target: session.profile.name + ' · ' + (0, copy_1.child)(directory, f.name),
                    baseline, current: baseline, acknowledged: baseline, busy: false, error: '',
                    stop: () => { },
                    upload: async (hash) => {
                        if (!session.open) {
                            throw new Error((0, language_1.t)('originalSshConnectionClosedLocalCopySaved') + path);
                        }
                        await (0, edited_file_1.publishDocument)(session.ssh, source, directory, f.name, path, doc.baseline, hash, this.recordBytes, this.checkTransfer);
                    },
                };
                doc.stop = (0, edited_file_1.watchDocument)(path, (hash) => this.zone.run(() => {
                    if (doc.current === hash) {
                        return;
                    }
                    doc.current = hash;
                    doc.error = '';
                    this.processSavedEdits();
                }), (error) => this.zone.run(() => { doc.error = error.message; }));
                this.edited.push(doc);
                p.status = (0, language_1.t)('localCopyForEditing') + path;
            }
            await (0, local_1.openEditor)(path);
        }
        catch (error) {
            p.status = String(error);
        }
    }
    async uploadEdit(doc) {
        if (this.locked || doc.busy || doc.current === doc.baseline) {
            return;
        }
        this.startTransfer((0, language_1.t)('savingToServer'));
        const version = doc.current;
        doc.busy = true;
        doc.error = '';
        try {
            const size = await (0, edited_file_1.documentSize)(doc.file);
            this.expectedBytes = size;
            this.beginRow(doc.file, size, doc.target);
            this.checkTransfer();
            await doc.upload(version);
            this.invalidateListings();
            this.finishRows((0, language_1.t)('done'));
            doc.baseline = doc.acknowledged = version;
            this.transferStatus = this.completedStatus((0, language_1.t)('savedToServer')) + ' · ' + doc.target;
        }
        catch (error) {
            this.finishRows(this.job?.signal.aborted ? (0, language_1.t)('canceled') : (0, language_1.t)('error'));
            this.transferStatus = (0, language_1.t)('notSaved') + String(error);
            if (doc.current === version || this.job?.signal.aborted) {
                doc.error = String(error);
            }
        }
        finally {
            doc.busy = false;
            this.job = undefined;
            this.processSavedEdits();
        }
    }
    pick(p, f, event) {
        if (this.locked || event.button !== 0) {
            return;
        }
        p.cancelSize();
        if (event.shiftKey && p.anchor) {
            this.range(p, f.name);
            return;
        }
        if (!event.ctrlKey && !event.metaKey) {
            p.marked.clear();
        }
        if (p.marked.has(f.name)) {
            p.marked.delete(f.name);
        }
        else {
            p.marked.add(f.name);
        }
        p.anchor = p.selected = f.name;
    }
    drag(p, f, event) {
        if (event.buttons === 1 && p.anchor && !this.locked) {
            this.range(p, f.name);
        }
    }
    range(p, end) {
        const a = p.files.findIndex(f => f.name === p.anchor);
        const b = p.files.findIndex(f => f.name === end);
        p.marked = new Set(p.files.slice(Math.max(0, Math.min(a, b)), Math.max(a, b) + 1).map(f => f.name));
        p.selected = end;
        p.cancelSize();
    }
    showMenu(p, f, event) {
        event.preventDefault();
        if (this.locked || p.busy) {
            return;
        }
        if (!p.marked.has(f.name)) {
            p.marked = new Set([f.name]);
            p.anchor = p.selected = f.name;
            p.cancelSize();
        }
        this.menu = { panel: p, x: event.clientX, y: event.clientY };
        this.view.detectChanges();
        const element = this.contextMenus.first.nativeElement;
        this.menu.x = Math.max(0, Math.min(event.clientX, window.innerWidth - element.offsetWidth - 4));
        this.menu.y = Math.max(0, Math.min(event.clientY, window.innerHeight - element.offsetHeight - 4));
        element.querySelector('button')?.focus();
    }
    unavailable(p, kind) {
        return this.locked || p.busy || !p.sftp || !p.marked.size || (kind === 'rename' && p.marked.size !== 1)
            || (['copy', 'move'].includes(kind) && !this.panels[1 - this.panels.indexOf(p)].sftp);
    }
    choose(p, kind) {
        this.menu = null;
        if (this.unavailable(p, kind) || !p.sftp) {
            return;
        }
        if (kind === 'path') {
            const base = p.profileId && !p.directory.startsWith('/') ? (0, local_1.directoryPath)('~', p.directory) : p.directory;
            const paths = p.files.filter(f => p.marked.has(f.name)).map(f => (0, copy_1.child)(base, f.name));
            if (paths.length) {
                this.platform.setClipboard({ text: paths.join('\n') });
                this.transferStatus = (0, language_1.t)('pathsCopiedToClipboard') + paths.length;
            }
            return;
        }
        if (kind === 'rename' || kind === 'delete') {
            this.pending = { panel: p, kind, names: [...p.marked], name: [...p.marked][0], directory: p.directory, access: p.sftp };
        }
        else {
            void this.action(p, kind);
        }
    }
    newFolder(p, kind = 'mkdir') {
        if (!p.sftp || p.busy || this.locked) {
            return;
        }
        this.pending = { panel: p, kind, names: [], name: '', directory: p.directory, access: p.sftp };
    }
    async confirmAction() {
        const d = this.pending;
        this.pending = null;
        if (!d || d.panel.directory !== d.directory || d.access !== d.panel.sftp) {
            return;
        }
        const p = d.panel;
        this.working = true;
        try {
            if (d.kind === 'file') {
                const target = (0, copy_1.child)(d.directory, d.name);
                if ((await d.access.readdir(d.directory)).some(e => e.name === d.name)) {
                    throw new Error((0, language_1.t)('nameAlreadyInUse'));
                }
                const stage = (0, copy_1.child)(d.directory, '.felwood-bridge-' + crypto.randomUUID());
                await d.access.mkdir(stage);
                const temp = (0, copy_1.child)(stage, 'empty');
                let staged = false;
                try {
                    const handle = await d.access.open(temp, 10);
                    staged = true;
                    await handle.close();
                    await d.access.rename(temp, target);
                    staged = false;
                }
                finally {
                    if (staged) {
                        await d.access.unlink(temp);
                    }
                    await d.access.rmdir(stage);
                }
                this.transferStatus = (0, language_1.t)('createdFile') + d.name;
            }
            else if (d.kind === 'mkdir') {
                await d.access.mkdir((0, copy_1.child)(d.directory, d.name));
                this.transferStatus = (0, language_1.t)('createdFolder') + d.name;
            }
            else if (d.kind === 'rename') {
                const from = (0, copy_1.child)(d.directory, d.names[0]);
                const to = (0, copy_1.child)(d.directory, d.name);
                if ((await d.access.readdir(d.directory)).some(f => f.name === d.name)) {
                    throw new Error((0, language_1.t)('nameAlreadyInUse'));
                }
                if (d.access === local_1.localFiles) {
                    await (0, local_1.renameLocal)(from, to);
                }
                else {
                    await d.access.rename(from, to);
                }
            }
            else if (d.kind === 'delete') {
                const client = p.tab?.sshSession?.ssh;
                if (p.profileId && !client) {
                    throw new Error((0, language_1.t)('sshConnectionClosed'));
                }
                await (0, remove_1.removeEntries)(d.access, d.directory, d.names, client);
            }
        }
        catch (error) {
            this.transferStatus = String(error);
        }
        finally {
            this.invalidateListings();
            await this.refresh(p);
            this.working = false;
            this.job = undefined;
        }
    }
    async removeSnapshot(access, snapshot) {
        for (const { path, file } of snapshot.reverse()) {
            if (file.isDirectory && !file.isSymlink) {
                await access.rmdir(path);
            }
            else {
                await access.unlink(path);
            }
        }
    }
    invalidateListings() {
        for (const panel of this.connections.flat()) {
            panel.listings.clear();
        }
    }
    async refresh(p) {
        const access = p.sftp;
        const directory = p.directory;
        if (!access) {
            return;
        }
        try {
            const entries = await access.readdir(directory);
            if (access === p.sftp && directory === p.directory) {
                p.rememberListing(directory, entries);
                p.files = entries;
                p.status = '';
            }
        }
        catch (error) {
            p.status = String(error);
        }
    }
    async folderSize(p, file) {
        const sizes = p.folderSizes;
        if (!p.sftp || sizes.get(file.name) === '…') {
            return;
        }
        sizes.set(file.name, '…');
        try {
            const tree = await (0, files_1.inventory)(p.sftp, p.directory, [file], () => {
                if (sizes !== p.folderSizes) {
                    throw new Error((0, language_1.t)('canceled'));
                }
            });
            const total = tree.reduce((n, item) => n + (item.file.isDirectory ? 0 : item.file.size), 0);
            sizes.set(file.name, (0, files_1.formatSize)(total));
        }
        catch (error) {
            sizes.delete(file.name);
            if (sizes === p.folderSizes) {
                p.status = String(error);
            }
        }
    }
    async measure(p) {
        if (!p.sftp) {
            return;
        }
        const version = ++p.sizeVersion;
        p.weight = (0, language_1.t)('calculating');
        try {
            const entries = p.files.filter(f => !p.marked.size || p.marked.has(f.name));
            const tree = await (0, files_1.inventory)(p.sftp, p.directory, entries, () => {
                if (version !== p.sizeVersion) {
                    throw new Error((0, language_1.t)('canceled'));
                }
            });
            if (version === p.sizeVersion) {
                p.weight = (0, files_1.formatSize)(tree.reduce((n, item) => n + (item.file.isDirectory ? 0 : item.file.size), 0));
            }
        }
        catch (error) {
            if (version === p.sizeVersion) {
                p.weight = '';
                p.status = String(error);
            }
        }
    }
    async action(p, kind) {
        if (this.unavailable(p, kind) || !p.sftp) {
            return;
        }
        const access = p.sftp;
        const directory = p.directory;
        const index = this.panels.indexOf(p);
        const names = [...p.marked];
        const selected = p.files.filter(file => p.marked.has(file.name));
        const total = selected.some(file => file.isDirectory) ? undefined : selected.reduce((sum, file) => sum + file.size, 0);
        this.startTransfer((0, language_1.t)('preparingTransfer'), total);
        let skipped = 0;
        this.working = true;
        let completed = 0;
        try {
            for (const name of names) {
                const file = p.files.find(f => f.name === name);
                if (!file || !(0, copy_1.copyable)(file)) {
                    throw new Error((0, language_1.t)('unsupportedItem') + name);
                }
                const check = () => { this.checkTransfer(); if (p.sftp !== access || directory !== p.directory) {
                    throw new Error((0, language_1.t)('connectionClosed'));
                } };
                check();
                const other = this.panels[1 - index];
                const target = kind === 'download' ? local_1.localFiles : other.sftp;
                const destination = kind === 'download' ? (0, local_1.directoryPath)((0, local_1.homeDirectory)(), 'Downloads') : other.directory;
                if (!target) {
                    throw new Error((0, language_1.t)('connectionClosed'));
                }
                const entries = await target.readdir(destination);
                const existing = entries.find(f => f.name === name);
                let output = name;
                let replace;
                const sourceSession = p.tab?.sshSession;
                const targetSession = kind === 'download' ? undefined : other.tab?.sshSession;
                const sameHost = sourceSession?.profile.options.host === targetSession?.profile.options.host &&
                    (sourceSession?.profile.options.port ?? 22) === (targetSession?.profile.options.port ?? 22);
                const sourcePath = (0, local_1.directoryPath)(directory, name);
                const targetPath = (0, local_1.directoryPath)(destination, name);
                if (sameHost && file.isDirectory && (targetPath.startsWith(sourcePath + '/') || sourcePath.startsWith(targetPath + '/'))) {
                    throw new Error((0, language_1.t)('sourceAndDestinationFoldersAreNested'));
                }
                if (existing) {
                    const samePath = sameHost && sourcePath === targetPath;
                    const canReplace = !samePath && file.isDirectory === existing.isDirectory && (0, copy_1.copyable)(existing);
                    check();
                    const choice = this.choices.get(canReplace) ?? await new Promise(resolve => {
                        this.conflict = { path: (0, copy_1.child)(destination, name), canReplace, directory: file.isDirectory && existing.isDirectory, all: false, resolve };
                        this.view.detectChanges();
                    });
                    this.conflict = undefined;
                    check();
                    if (choice === 'cancel') {
                        throw new Error((0, language_1.t)('transferCanceled'));
                    }
                    if (choice === 'skip') {
                        if (this.expectedBytes !== undefined) {
                            this.expectedBytes -= file.size;
                        }
                        skipped++;
                        continue;
                    }
                    if (choice === 'rename') {
                        let suffix = 2;
                        do {
                            output = name + ' (' + suffix++ + ')';
                        } while (entries.some(f => f.name === output));
                    }
                    else if (choice === 'replace' && canReplace) {
                        const client = other.tab?.sshSession?.ssh;
                        replace = target === local_1.localFiles ? local_1.renameLocal : async (from, to) => {
                            if (!client) {
                                throw new Error((0, language_1.t)('connectionClosed'));
                            }
                            await (0, remote_command_1.runChecked)(client, 'mv -fT -- ' + (0, remote_command_1.quote)(from) + ' ' + (0, remote_command_1.quote)(to));
                        };
                    }
                }
                check();
                if (kind === 'download') {
                    await (0, copy_1.copyEntry)(access, directory, file, local_1.localFiles, destination, output, check, undefined, { progress: this.recordBytes, begin: (n, size, from, to) => this.beginRow(n, size, this.connectionName(p) + ':' + from + ' → ' + to), replace });
                }
                else {
                    const snapshot = kind === 'move' ? await (0, files_1.inventory)(access, directory, [file], check) : [];
                    p.selected = name;
                    if (await this.copySelected(index, output, undefined, replace) === undefined) {
                        throw new Error(this.transferStatus);
                    }
                    if (kind === 'move') {
                        check();
                        const live = (await access.readdir(directory)).find(entry => entry.name === name);
                        if (!live) {
                            throw new Error((0, language_1.t)('sourceChanged'));
                        }
                        const current = await (0, files_1.inventory)(access, directory, [live], check);
                        const signature = (items) => JSON.stringify(items.map(({ path, file }) => [path, file.mode, file.size, +file.modified]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
                        if (signature(snapshot) !== signature(current)) {
                            throw new Error((0, language_1.t)('sourceChangedCopyRetained'));
                        }
                        check();
                        await this.removeSnapshot(access, snapshot);
                    }
                }
                this.finishRows((0, language_1.t)('done'));
                completed++;
            }
            this.transferStatus = this.completedStatus((kind === 'download' ? (0, language_1.t)('downloadedToDownloads') : (0, language_1.t)('processed')) + completed + (skipped ? (0, language_1.t)('skipped') + skipped : ''));
        }
        catch (error) {
            this.finishRows(this.job?.signal.aborted ? (0, language_1.t)('canceled') : (0, language_1.t)('error'));
            this.transferStatus = (0, language_1.t)('processedCount', { completed, total: names.length }) + '. ' + String(error);
        }
        finally {
            this.invalidateListings();
            await this.refresh(p);
            this.working = false;
            this.job = undefined;
        }
    }
    endpoint(panel) {
        const session = panel.tab?.sshSession;
        if (!session?.open) {
            throw new Error((0, language_1.t)('sshConnectionClosed'));
        }
        return { alias: session.profile.name, host: session.profile.options.host,
            port: session.profile.options.port ?? 22, user: session.authUsername };
    }
    async copySelected(index, name, archiveOverride, replace) {
        const source = this.panels[index];
        const target = this.panels[1 - index];
        const file = source.files.find(entry => entry.name === source.selected);
        if (this.copying || !source.sftp || !target.sftp || !file) {
            return;
        }
        const ownJob = !this.job;
        if (ownJob) {
            this.startTransfer((0, language_1.t)('copying'), file.isDirectory ? undefined : file.size);
        }
        this.copying = true;
        this.transferStatus = (0, language_1.t)('copyingLabel') + file.name;
        const from = source.sftp;
        const to = target.sftp;
        const check = () => {
            this.checkTransfer();
            if (source.sftp !== from || target.sftp !== to) {
                throw new Error((0, language_1.t)('connectionClosed'));
            }
        };
        try {
            const remotePair = Boolean(source.profileId && target.profileId);
            const mode = !remotePair ? 'sftp' : archiveOverride === undefined ? this.mode : (archiveOverride ? 'tar' : 'sftp');
            const plan = file.isDirectory && mode === 'auto'
                ? await (0, copy_1.inspectTree)(from, source.directory, file, target.directory, name ?? file.name, check)
                : undefined;
            check();
            const archive = !replace && file.isDirectory && (mode === 'tar' || (plan !== undefined && (0, copy_1.preferArchive)(plan)));
            const method = archive ? 'tar' : 'SFTP';
            this.transferStatus = (0, language_1.t)('copyingVia') + method;
            let bytes;
            if (archive) {
                this.beginRow(file.name + ' (tar)', 0, this.connectionName(source) + ' → ' + this.connectionName(target));
                if (!this.isDirectory(source)) {
                    throw new Error((0, language_1.t)('chooseAFolder'));
                }
                const output = name ?? file.name;
                if (!output || output === '.' || output === '..' || output.includes('/')) {
                    throw new Error((0, language_1.t)('invalidName'));
                }
                if ((await to.readdir(target.directory)).some(f => f.name === output)) {
                    throw new Error((0, language_1.t)('destinationAlreadyExists'));
                }
                const token = '.felwood-bridge-' + crypto.randomUUID();
                const staging = target.directory + '/' + token;
                const endpoints = [this.endpoint(source), this.endpoint(target)];
                const controller = this.job;
                const subscriptions = [from, to].map(session => session.closed$?.subscribe(() => controller.abort()));
                try {
                    await to.mkdir(staging);
                    try {
                        bytes = await (0, archive_1.transferArchive)(endpoints[0], endpoints[1], source.directory + '/' + file.name, staging, token, controller.signal, this.recordBytes);
                        check();
                        await to.rename(staging, target.directory + '/' + output);
                    }
                    catch (error) {
                        throw new Error(String(error) + (0, language_1.t)('workingFolderAtDestination') + staging);
                    }
                }
                finally {
                    subscriptions.forEach(subscription => subscription?.unsubscribe());
                }
            }
            else {
                bytes = await (0, copy_1.copyEntry)(from, source.directory, file, to, target.directory, name ?? file.name, check, plan, { progress: this.recordBytes, begin: (n, size, from, to) => this.beginRow(n, size, this.connectionName(source) + ':' + from + ' → ' + this.connectionName(target) + ':' + to), replace });
            }
            this.transferStatus = (archive ? (0, language_1.t)('archiveBytesTransferred') : (remotePair ? (0, language_1.t)('bytesCopiedViaSftp') : (0, language_1.t)('bytesCopied'))) + bytes;
            const entries = await to.readdir(target.directory);
            this.invalidateListings();
            if (target.sftp === to) {
                target.rememberListing(target.directory, entries);
                target.files = entries;
            }
            if (ownJob) {
                this.transferStatus = this.completedStatus(this.transferStatus);
            }
            return bytes;
        }
        catch (error) {
            this.transferStatus = error instanceof Error ? error.message : String(error);
            return undefined;
        }
        finally {
            this.copying = false;
            if (ownJob) {
                this.job = undefined;
            }
        }
    }
    destroy(skipDestroyedEvent = false) {
        clearTimeout(this.editTimer);
        for (const doc of this.edited) {
            doc.stop();
        }
        this.edited.length = 0;
        this.cancelTransfer();
        for (const panel of this.connections.flat()) {
            panel.reset();
        }
        super.destroy(skipDestroyedEvent);
    }
};
__decorate([
    (0, core_1.ViewChildren)('fileList')
], BridgeTab.prototype, "fileLists", void 0);
__decorate([
    (0, core_1.ViewChildren)('terminalHost', { read: core_1.ViewContainerRef })
], BridgeTab.prototype, "terminalHosts", void 0);
__decorate([
    (0, core_1.ViewChildren)('contextMenu')
], BridgeTab.prototype, "contextMenus", void 0);
BridgeTab = __decorate([
    (0, core_1.Component)({ template: panel_view_1.template, styles: [panel_view_1.styles] }),
    __param(0, (0, core_1.Inject)(core_1.Injector)),
    __param(1, (0, core_1.Inject)(tabby_core_1.ProfilesService)),
    __param(2, (0, core_1.Inject)(core_1.NgZone)),
    __param(3, (0, core_1.Inject)(tabby_core_1.PlatformService)),
    __param(4, (0, core_1.Inject)(core_1.ChangeDetectorRef)),
    __param(5, (0, core_1.Inject)(tabby_core_1.SelectorService))
], BridgeTab);
exports.BridgeTab = BridgeTab;
let BridgeRecovery = class BridgeRecovery extends tabby_core_1.TabRecoveryProvider {
    async applicableTo(token) {
        return token.type === bridgeRecoveryType;
    }
    async recover() {
        return { type: BridgeTab };
    }
};
BridgeRecovery = __decorate([
    (0, core_1.Injectable)()
], BridgeRecovery);
let BridgeButton = class BridgeButton extends tabby_core_1.ToolbarButtonProvider {
    constructor(application) {
        super();
        this.application = application;
    }
    provide() {
        return [{ title: 'Felwood Bridge', icon: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 4h20v16H2zm2 2v12h7V6zm9 0v12h7V6z"/></svg>',
                click: () => this.application.openNewTab({ type: BridgeTab }) }];
    }
};
BridgeButton = __decorate([
    (0, core_1.Injectable)(),
    __param(0, (0, core_1.Inject)(tabby_core_1.AppService))
], BridgeButton);
let BridgeModule = class BridgeModule {
};
BridgeModule = __decorate([
    (0, core_1.NgModule)({
        imports: [common_1.CommonModule], declarations: [BridgeTab],
        providers: [
            { provide: tabby_core_1.ToolbarButtonProvider, useClass: BridgeButton, multi: true },
            { provide: tabby_core_1.TabRecoveryProvider, useClass: BridgeRecovery, multi: true },
        ],
    })
], BridgeModule);
exports.default = BridgeModule;
