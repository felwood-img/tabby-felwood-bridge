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
const layout_1 = require("./layout");
const transfer_view_1 = require("./transfer-view");
const language_1 = require("./language");
const resume_download_1 = require("./resume-download");
const remote_command_1 = require("./remote-command");
const remote_listing_1 = require("./remote-listing");
const permissions_1 = require("./permissions");
const edited_file_1 = require("./edited-file");
const remove_1 = require("./remove");
const panel_view_1 = require("./panel-view");
const files_1 = require("./files");
const local_1 = require("./local");
const pane_archive_1 = require("./pane-archive");
const archive_1 = require("./archive");
const move_1 = require("./move");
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
        this.selected = '';
        this.directory = (0, local_1.homeDirectory)();
        this.draft = this.directory;
        this.frequentPaths = [];
        this.favorites = [];
        this.suggestions = [];
        this.activeSuggestion = -1;
        this.revision = 0;
        this.status = (0, language_1.t)('chooseAFolder');
        this.errorStatus = '';
        this.marked = new Set();
        this.anchor = '';
        this.history = [];
        this.forward = [];
        this.folderSizes = new Map();
        this.weight = '';
        this.sizeVersion = 0;
        this.key = 'name';
        this.direction = 1;
        this.fileCount = 0;
        this.listings = new Map();
        this.rows = [];
        this.filter = '';
        this.visible = [];
        this.consoleOpen = false;
        this.consoleRevision = 0;
        this.consoleStarted = false;
        this.consoleHeight = 180;
        this.generation = 0;
        this.refreshRevision = 0;
        this.needsReconnect = false;
        this.refreshing = false;
        this.opening = '';
        this.busy = false;
    }
    get favoritesKey() { return 'felwood-bridge.favorites.' + (this.profileId ? 'ssh.' + this.profileId : 'local'); }
    get pinned() { return this.favorites.includes(this.directory); }
    get listing() { return this.rows; }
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
    get files() { return this.visible; }
    applyFilter(value) {
        this.filter = value;
        const parts = value.toLocaleLowerCase().split('*');
        this.visible = this.rows.filter(file => {
            const name = file.name.toLocaleLowerCase();
            if (parts.length === 1) {
                return name.includes(parts[0]);
            }
            if (!name.startsWith(parts[0])) {
                return false;
            }
            let offset = parts[0].length;
            for (const part of parts.slice(1, -1)) {
                const index = name.indexOf(part, offset);
                if (index < 0) {
                    return false;
                }
                offset = index + part.length;
            }
            return name.slice(offset).endsWith(parts[parts.length - 1]);
        });
        this.fileCount = this.visible.filter(f => !f.isDirectory).length;
        this.marked = new Set(this.visible.filter(f => this.marked.has(f.name)).map(f => f.name));
        if (!this.visible.some(f => f.name === this.selected)) {
            this.selected = this.anchor = '';
        }
        this.prefix = '';
        this.cancelSize();
    }
    set files(value) {
        this.folderSizes = new Map();
        this.rows = (0, files_1.orderFiles)(value, this.key, this.direction);
        this.applyFilter(this.filter);
    }
    cancelSize() { this.sizeVersion++; this.weight = ''; }
    sort(key) {
        this.direction = this.key === key ? -this.direction : 1;
        this.key = key;
        this.rows = (0, files_1.orderFiles)(this.rows, key, this.direction);
        this.applyFilter(this.filter);
    }
    get tab() { return this.terminal?.instance; }
    reset() {
        this.needsReconnect = false;
        this.prefix = '';
        this.listings.clear();
        this.history = [];
        this.forward = [];
        this.refreshRevision++;
        this.refreshing = false;
        this.generation++;
        this.edit(this.directory);
        const terminal = this.terminal;
        this.consoleOpen = false;
        this.consoleRevision++;
        this.consoleStarted = false;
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
const lastClosedPanesKey = 'felwood-bridge.lastClosedPanes';
let FilePartsPipe = class FilePartsPipe {
    transform(name) {
        // Не разрываем пару суррогатов между двумя частями имени.
        const letters = Array.from(name);
        return { start: letters.slice(0, -14).join(''), end: letters.slice(-14).join('') };
    }
};
FilePartsPipe = __decorate([
    (0, core_1.Pipe)({ name: 'fileParts' })
], FilePartsPipe);
let BridgeTab = class BridgeTab extends tabby_core_1.BaseTabComponent {
    snapshotPanes() {
        return this.connections.map((group, side) => ({
            active: group.indexOf(this.panels[side]),
            tabs: group.map(({ profileId, directory, history }) => ({
                profileId, directory, history: history.slice(-100),
            })),
        }));
    }
    async getRecoveryToken() {
        return { type: bridgeRecoveryType, panes: this.snapshotPanes() };
    }
    set savedPanes(panes) {
        if (!Array.isArray(panes)) {
            return;
        }
        this.connections.forEach((group, side) => {
            const saved = panes[side];
            if (!Array.isArray(saved?.tabs)) {
                return;
            }
            const tabs = [];
            for (const entry of saved.tabs) {
                if (!entry || typeof entry.profileId !== 'string' || typeof entry.directory !== 'string') {
                    continue;
                }
                const panel = new Panel();
                panel.profileId = entry.profileId;
                panel.directory = entry.directory || (entry.profileId ? '/' : (0, local_1.homeDirectory)());
                if (Array.isArray(entry.history)) {
                    panel.history = entry.history.filter(path => typeof path === 'string').slice(-100);
                }
                panel.edit(panel.directory);
                if (panel.profileId) {
                    panel.status = (0, language_1.t)('resumeConnection');
                }
                tabs.push(panel);
            }
            if (!tabs.length) {
                return;
            }
            group.splice(0, group.length, ...tabs);
            this.panels[side] = tabs[saved.active] ?? tabs[0];
        });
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
        const panel = this.draggingTab;
        if (!panel) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        this.draggingTab = undefined;
        if (this.locked) {
            return;
        }
        const source = this.connections.findIndex(group => group.includes(panel));
        if (source < 0) {
            return;
        }
        const origin = this.connections[source];
        const destination = this.connections[side];
        const from = origin.indexOf(panel);
        const to = target ? destination.indexOf(target) : destination.length;
        if (to < 0) {
            return;
        }
        if (source === side) {
            destination.splice(to, 0, origin.splice(from, 1)[0]);
            this.recoveryStateChangedHint.next();
            return;
        }
        // Angular пересоздаёт представление панели при переносе между двумя ngFor.
        // Отсоединяем терминал до этого, чтобы его SSH-сессия продолжала работать.
        const terminal = panel.terminal ?? panel.localTerminal;
        const host = this.terminalHost(panel);
        const view = terminal && host.length ? host.detach(0) : null;
        origin.splice(from, 1);
        destination.splice(to, 0, panel);
        if (!origin.length) {
            const local = new Panel();
            origin.push(local);
            void this.connect(local);
        }
        if (this.panels[source] === panel) {
            this.panels[source] = origin[Math.max(0, from - 1)];
        }
        this.activate(side, panel);
        if (view) {
            this.terminalHost(panel).insert(view);
        }
    }
    async cloneConnection(side, original) {
        this.tabMenu = undefined;
        if (this.locked || original.busy) {
            return;
        }
        const clone = new Panel();
        clone.profileId = original.profileId;
        clone.directory = original.directory;
        clone.edit(clone.directory);
        clone.history = original.history.slice();
        clone.forward = original.forward.slice();
        clone.key = original.key;
        clone.direction = original.direction;
        clone.filter = original.filter;
        const group = this.connections[side];
        group.splice(group.indexOf(original) + 1, 0, clone);
        this.activate(side, clone);
        await this.connect(clone, clone.directory, true);
    }
    openTabMenu(side, panel, event) {
        event.preventDefault();
        if (this.locked || panel.busy) {
            return;
        }
        this.menu = null;
        this.tabMenu = { side, panel, x: Math.max(0, Math.min(event.clientX, innerWidth - 200)),
            y: Math.max(0, Math.min(event.clientY, innerHeight - 86)) };
    }
    blurConsoles(except) {
        for (const panel of this.connections.flat()) {
            const terminal = panel.tab ?? panel.localTerminal?.instance;
            if (panel !== except && terminal?.hasFocus) {
                terminal.emitBlurred();
            }
        }
    }
    consoleFocus(panel, focused) {
        const terminal = panel.tab ?? panel.localTerminal?.instance;
        if (!terminal) {
            return;
        }
        if (!focused || !this.hasFocus || !this.panels.includes(panel)) {
            if (terminal.hasFocus) {
                terminal.emitBlurred();
            }
            return;
        }
        this.blurConsoles(panel);
        if (!terminal.hasFocus) {
            terminal.emitFocused();
        }
    }
    guardConsolePaste(panel, component) {
        const terminal = component.instance;
        const paste = terminal.paste.bind(terminal);
        terminal.paste = async () => {
            if (this.hasFocus && this.panels.includes(panel) && component.location.nativeElement.contains(document.activeElement)) {
                await paste();
            }
        };
    }
    async toggleConsole(panel) {
        if (!panel.sftp || panel.busy) {
            return;
        }
        const revision = ++panel.consoleRevision;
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
                if (!params || revision !== panel.consoleRevision || panel.generation !== generation || !panel.consoleOpen || panel.localTerminal) {
                    return;
                }
                const terminal = this.terminalHost(panel).createComponent(params.type);
                this.fitTerminalHost(terminal.location.nativeElement);
                panel.localTerminal = terminal;
                this.guardConsolePaste(panel, terminal);
                Object.assign(terminal.instance, params.inputs);
                terminal.changeDetectorRef.detectChanges();
            }
            this.view.detectChanges();
            const terminal = panel.tab ?? panel.localTerminal?.instance;
            this.consoleFocus(panel, true);
            if (!terminal) {
                return;
            }
            const first = !panel.consoleStarted;
            panel.consoleStarted = true;
            if (first && !panel.profileId) {
                return;
            }
            const shell = terminal;
            const current = () => panel.consoleOpen && panel.consoleRevision === revision && panel.generation === generation;
            const deadline = Date.now() + 5000;
            while (current() && !shell.session?.open && Date.now() < deadline) {
                await new Promise(resolve => setTimeout(resolve, 100));
            }
            if (!current() || !shell.session?.open || shell.alternateScreenActive) {
                return;
            }
            if (!first && !this.atShellPrompt(shell)) {
                return;
            }
            const path = panel.directory;
            if (/[\x00-\x1f\x7f]/.test(path)) {
                return;
            }
            const destination = path.startsWith('/') ? (0, remote_command_1.quote)(path) : '"$HOME"/' + (0, remote_command_1.quote)(path);
            shell.sendInput(' cd -- ' + destination + '\r');
        }
        catch (error) {
            if (generation === panel.generation) {
                panel.consoleOpen = false;
                panel.status = String(error);
            }
        }
    }
    atShellPrompt(shell) {
        // Не вводим команду поверх набранного текста или в открытой программе.
        const frontend = shell.frontend;
        const buffer = frontend?.xterm?.buffer.active;
        if (!buffer) {
            return false;
        }
        const line = buffer.getLine(buffer.baseY + buffer.cursorY);
        if (!line || line.translateToString(true, buffer.cursorX).trim()) {
            return false;
        }
        return /[$#%❯➜]\s*$/.test(line.translateToString(false, 0, buffer.cursorX));
    }
    fitTerminalHost(element) {
        // Angular создаёт компонент Tabby вне области стилей родительского шаблона.
        Object.assign(element.style, { position: 'absolute', inset: '0', height: '100%', minHeight: '0', overflow: 'hidden', boxSizing: 'border-box' });
    }
    terminalHost(panel) {
        return this.terminalHosts.find(container => container.element.nativeElement.parentElement.dataset.panel === String(panel.id));
    }
    stepPaneWidth(step, event) {
        event.preventDefault();
        this.paneSplit = Math.max(15, Math.min(85, this.paneSplit + step));
    }
    resizePanes(event) {
        const grip = event.currentTarget;
        const area = grip.parentElement;
        if (event.button === 0) {
            grip.focus({ preventScroll: true });
        }
        (0, layout_1.dragGrip)(event, next => {
            const rect = area.getBoundingClientRect();
            if (rect.width) {
                this.paneSplit = Math.max(15, Math.min(85, Math.round(100 * (next.clientX - rect.left) / rect.width)));
            }
        });
    }
    resizeConsole(panel, event) {
        const frame = event.currentTarget.parentElement;
        const start = frame.offsetHeight;
        (0, layout_1.dragGrip)(event, next => {
            panel.consoleHeight = Math.max(60, Math.min(frame.parentElement.clientHeight * .8, start + event.clientY - next.clientY));
        });
    }
    openCrumb(panel, path) {
        this.focusList(panel);
        void this.openDirectory(panel, path);
    }
    focusList(panel) {
        this.fileLists.find(list => list.nativeElement.dataset.panel === String(panel.id))
            ?.nativeElement.focus({ preventScroll: true });
    }
    activate(side, panel, connectOnSelect = false) {
        if (this.locked) {
            return;
        }
        this.activeSide = side;
        if (this.panels[side] !== panel) {
            this.linkedRoots = undefined;
        }
        this.panels[side] = panel;
        this.menu = null;
        this.columnMenu = undefined;
        this.view.detectChanges();
        this.focusList(panel);
        this.fileLists.find(list => list.nativeElement.dataset.panel === String(panel.id))?.nativeElement
            .closest('section')?.querySelector('.connection-tab.current')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        this.recoveryStateChangedHint.next();
        if (connectOnSelect && panel.profileId && !panel.sftp && !panel.busy) {
            void this.resumeConnection(panel);
        }
    }
    async resumeConnection(panel) {
        await this.profilesReady;
        if (this.connections.some(group => group.includes(panel))) {
            if (panel.needsReconnect) {
                await this.openDirectory(panel, panel.directory);
            }
            else {
                await this.connect(panel, panel.directory, true);
            }
        }
    }
    closeConnection(side, panel) {
        if (this.locked) {
            return;
        }
        const group = this.connections[side];
        const index = group.indexOf(panel);
        if (index < 0) {
            return;
        }
        panel.reset();
        group.splice(index, 1);
        this.recoveryStateChangedHint.next();
        if (!group.length) {
            const local = new Panel();
            group.push(local);
            void this.connect(local);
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
        this.activate(side, panel, true);
    }
    get editorApplication() {
        return localStorage.getItem('felwood-bridge.editorApplication') || '';
    }
    async chooseEditor() {
        this.editorError = '';
        try {
            const application = await (0, local_1.pickEditorApplication)();
            if (application) {
                localStorage.setItem('felwood-bridge.editorApplication', application);
            }
        }
        catch (error) {
            this.editorError = String(error);
        }
    }
    resetEditor() {
        localStorage.removeItem('felwood-bridge.editorApplication');
        this.editorError = '';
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
        this.paneSplit = 50;
        this.editorError = '';
        this.profiles = [];
        this.compare = false;
        this.comparisons = [new files_1.DirectoryComparison(), new files_1.DirectoryComparison()];
        this.t = language_1.t;
        this.copyable = copy_1.copyable;
        this.copying = false;
        this.transferStatus = '';
        this.settingsOpen = false;
        this.transferError = '';
        this.menuOpen = false;
        this.rows = [];
        this.previousBatches = [];
        this.batchTitle = '';
        this.batchTotal = 0;
        this.batchFinished = 0;
        this.batchFolders = false;
        this.clock = new transfer_view_1.TransferClock();
        this.canPause = false;
        this.queueHeight = 178;
        this.waitForResume = async () => {
            await this.clock.wait();
            this.checkTransfer();
        };
        this.planFolder = (count, bytes) => {
            if (!this.batchFolders) {
                return;
            }
            this.batchTotal = count;
            this.expectedBytes = bytes;
        };
        this.waitingNames = [];
        this.parallelLimits = [1, 2, 3, 4, 5, 6, 7, 8];
        this.adjustSize = (delta) => {
            if (this.expectedBytes !== undefined) {
                this.expectedBytes += delta;
            }
        };
        this.lastPaint = 0;
        this.choices = new Map();
        this.transferredBytes = 0;
        this.batchBrowsing = false;
        this.downloads = new Map();
        this.restoredBytes = 0;
        this.timestamp = new Intl.DateTimeFormat(language_1.locale, { year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
        this.recordBytes = (delta) => {
            if (this.rows[0]) {
                this.rows[0].bytes += delta;
            }
            this.recordTotal(delta);
        };
        this.checkTransfer = () => {
            if (this.job?.signal.aborted) {
                throw new Error((0, language_1.t)('transferCanceled'));
            }
        };
        this.columns = files_1.columns;
        this.layouts = [0, 1].map(side => new layout_1.ColumnLayout('felwood-bridge.columns.' + side));
        this.columnX = 0;
        this.columnY = 0;
        this.formatSize = files_1.formatSize;
        this.permissions = files_1.permissions;
        this.actions = [
            { id: 'copy', label: (0, language_1.t)('copy'), keys: ['⌃⌥C', 'F5'] },
            { id: 'copyTar', label: (0, language_1.t)('copyTar'), keys: [] },
            { id: 'move', label: (0, language_1.t)('move'), keys: ['⌃⌥M', 'F6'] },
            { id: 'path', label: (0, language_1.t)('copyPath'), keys: ['⌥⌘C'] },
            { id: 'download', label: (0, language_1.t)('downloadToMac'), keys: ['⌃⌥D', '⇧F5'] },
            { id: 'rename', label: (0, language_1.t)('rename'), keys: ['⌃⌥R', 'F2', '⇧F6'] },
            { id: 'archive', label: (0, language_1.t)('archiveItems'), keys: ['⌃⌥A'] },
            { id: 'extract', label: (0, language_1.t)('extractArchive'), keys: ['⌃⌥U'] },
            { id: 'delete', label: (0, language_1.t)('delete'), keys: ['⌃⌥Backspace', 'F8'] },
        ];
        this.menu = null;
        this.pending = null;
        this.working = false;
        this.rights = null;
        this.queuedCopies = [];
        this.setTitle('Felwood Bridge');
        this.blurred$.subscribe(() => this.blurConsoles());
    }
    async ngOnInit() {
        this.profilesReady = this.loadProfiles();
        const local = this.connections.flat().filter(panel => !panel.profileId);
        await Promise.all([this.profilesReady, ...local.map(panel => this.connect(panel, panel.directory, true))]);
    }
    async loadProfiles() {
        this.profiles = (await this.profilesService.getProfiles()).filter(p => p.type === 'ssh' && !p.isTemplate && p.id);
    }
    connectionName(panel) {
        return this.profiles.find(profile => profile.id === panel.profileId)?.name ?? (panel.profileId || (0, language_1.t)('myComputer'));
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
        this.linkedRoots = undefined;
        panel.reset();
        panel.profileId = id;
        this.updateFrequentPaths(panel);
        panel.directory = id ? '/' : (0, local_1.homeDirectory)();
        this.recoveryStateChangedHint.next();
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
    pin(panel) {
        const next = panel.pinned ? panel.favorites.filter(item => item !== panel.directory) :
            [panel.directory, ...panel.favorites];
        try {
            localStorage.setItem(panel.favoritesKey, JSON.stringify(next));
            this.updateFrequentPaths(panel);
        }
        catch (error) {
            panel.errorStatus = panel.status = String(error);
        }
    }
    updateFrequentPaths(panel, visited) {
        const key = 'felwood-bridge.paths.' + (panel.profileId ? 'ssh.' + panel.profileId : 'local');
        try {
            let history = [];
            const stored = JSON.parse(localStorage.getItem(key) || '[]');
            if (Array.isArray(stored)) {
                history = stored.filter(entry => entry && typeof entry.path === 'string' &&
                    Number.isSafeInteger(entry.count) && Number.isFinite(entry.time));
            }
            if (visited) {
                const previous = history.find(entry => entry.path === visited);
                history = history.filter(entry => entry.path !== visited);
                history.unshift({ path: visited, count: (previous?.count ?? 0) + 1, time: Date.now() });
            }
            history.sort((a, b) => b.count - a.count || b.time - a.time);
            if (visited) {
                localStorage.setItem(key, JSON.stringify(history.slice(0, 100)));
            }
            const saved = JSON.parse(localStorage.getItem(panel.favoritesKey) || '[]');
            const favorites = Array.isArray(saved) ? saved.filter(path => typeof path === 'string') : [];
            const paths = history.map(entry => entry.path).filter(path => !favorites.includes(path)).slice(0, 12);
            for (const other of this.connections.flat()) {
                if (other.profileId === panel.profileId) {
                    other.frequentPaths = paths;
                    other.favorites = favorites;
                }
            }
        }
        catch {
            panel.frequentPaths = [];
        }
    }
    lostConnection(panel, error) {
        return !!panel.profileId && (panel.needsReconnect || panel.tab?.sshSession?.open === false ||
            /session closed|connection (?:is )?(?:closed|lost|reset)|channel (?:is )?closed|ECONNRESET|EPIPE/i.test(String(error ?? '')));
    }
    async recoverDirectory(panel, directory, remember) {
        const previous = panel.directory;
        const history = panel.history.slice();
        const forward = panel.forward.slice();
        panel.reset();
        panel.history = history;
        panel.forward = forward;
        const generation = panel.generation + 1;
        await this.connect(panel, directory);
        if (panel.generation === generation && panel.sftp && remember && previous !== panel.directory) {
            panel.history.push(previous);
            panel.forward = [];
            this.recoveryStateChangedHint.next();
        }
    }
    get bothConnected() { return this.panels.every(p => p.sftp && !p.busy); }
    toggleLink() {
        this.linkedRoots = !this.linkedRoots && this.bothConnected ? this.panels.map(p => p.directory) : undefined;
    }
    async openDirectory(panel, requested, remember = true) {
        const side = this.panels.indexOf(panel);
        const roots = this.linkedRoots;
        const previous = panel.directory;
        const other = this.panels[1 - side];
        const opposite = other?.directory;
        if (panel.busy) {
            return;
        }
        await this.readDirectory(panel, requested, remember);
        if (!roots || this.linkedRoots !== roots || !other || panel.directory === previous) {
            return;
        }
        const path = (0, layout_1.linkedDirectory)(panel.directory, roots[side], roots[1 - side]);
        if (path && other.sftp && !other.busy && other.directory === opposite) {
            await this.readDirectory(other, path);
            if (other.directory === path) {
                return;
            }
        }
        if (this.linkedRoots === roots) {
            this.linkedRoots = undefined;
            panel.status = (0, language_1.t)('linkStopped');
        }
    }
    async readDirectory(panel, requested, remember = true) {
        if ((this.copying && !this.batchBrowsing) || panel.busy) {
            return;
        }
        let directory = requested ?? this.resolvePath(panel, panel.draft);
        const access = panel.sftp;
        if (this.lostConnection(panel)) {
            await this.recoverDirectory(panel, directory, remember);
            return;
        }
        if (!access) {
            await this.connect(panel, directory);
            return;
        }
        const generation = panel.generation;
        panel.busy = true;
        panel.refreshRevision++;
        panel.refreshing = false;
        panel.edit(panel.draft);
        try {
            const saved = panel.listings.get(directory);
            const cached = saved && Date.now() - saved.time < 10000 ? saved.entries : undefined;
            if (!cached) {
                panel.opening = directory;
                this.view.detectChanges();
            }
            let entries;
            let filter = '';
            try {
                entries = cached ?? await access.readdir(directory);
            }
            catch (error) {
                if (requested !== undefined || directory.endsWith('/') || this.lostConnection(panel, error)) {
                    throw error;
                }
                const parent = (0, local_1.directoryPath)(directory, '..');
                const name = directory.slice(directory.lastIndexOf('/') + 1);
                entries = await access.readdir(parent);
                if (!entries.some(entry => entry.name === name && !entry.isDirectory)) {
                    throw error;
                }
                directory = parent;
                filter = name;
            }
            if (panel.generation !== generation) {
                return;
            }
            if (!cached) {
                panel.rememberListing(directory, entries);
            }
            if (remember && panel.directory !== directory) {
                panel.history.push(panel.directory);
                panel.forward = [];
            }
            if (panel.directory !== directory) {
                panel.filter = '';
                this.updateFrequentPaths(panel, directory);
            }
            panel.prefix = '';
            panel.marked.clear();
            panel.directory = directory;
            this.recoveryStateChangedHint.next();
            panel.edit(directory);
            panel.selected = '';
            if (filter) {
                panel.filter = filter;
            }
            panel.files = entries;
            panel.status = '';
        }
        catch (error) {
            if (panel.generation !== generation) {
                return;
            }
            if (this.lostConnection(panel, error)) {
                await this.recoverDirectory(panel, directory, remember);
            }
            else {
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
        if (event.key === 'Tab') {
            event.stopPropagation();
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
            panel.draft = options[panel.activeSuggestion];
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
            const directory = this.resolvePath(panel, parent);
            const entries = await access.readdir(directory);
            const matches = [];
            for (const file of entries) {
                if (revision !== panel.revision) {
                    return;
                }
                if (file.name === '.' || file.name === '..' || !file.name.startsWith(prefix)) {
                    continue;
                }
                if (file.isSymlink) {
                    const path = (0, copy_1.child)(directory, file.name);
                    try {
                        const isDirectory = panel.profileId
                            ? (await access.stat(path)).isDirectory
                            : await (0, local_1.localDirectoryTarget)(path);
                        if (!isDirectory) {
                            continue;
                        }
                    }
                    catch {
                        continue;
                    }
                }
                else if (!file.isDirectory) {
                    continue;
                }
                matches.push(parent + file.name + '/');
            }
            if (revision !== panel.revision) {
                return;
            }
            matches.sort();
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
        panel.status = panel.profileId ? (0, language_1.t)('connectingViaSsh') : (0, language_1.t)('opening') + ' ' + requested;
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
                this.updateFrequentPaths(panel, directory);
                panel.directory = directory;
                this.recoveryStateChangedHint.next();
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
            this.guardConsolePaste(panel, terminal);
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
                if (panel.sftp !== sftp) {
                    return;
                }
                panel.sftp = undefined;
                panel.needsReconnect = true;
                panel.listings.clear();
                panel.status = (0, language_1.t)('disconnected');
                this.view.markForCheck();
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
                this.updateFrequentPaths(panel, directory);
                panel.directory = directory;
                this.recoveryStateChangedHint.next();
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
            if (!panel.consoleOpen) {
                tab.emitBlurred();
            }
        }
        catch (error) {
            if (generation === panel.generation) {
                const history = panel.history;
                panel.reset();
                panel.history = history;
                panel.status = (0, language_1.t)('connectionError') + (error instanceof Error ? error.message : String(error));
            }
        }
        finally {
            if (generation === panel.generation) {
                panel.busy = false;
            }
        }
    }
    resizeQueue(event) {
        const grip = event.currentTarget;
        const height = grip.parentElement.offsetHeight;
        const maximum = grip.parentElement.parentElement.clientHeight * .55;
        (0, layout_1.dragGrip)(event, next => {
            this.queueHeight = Math.max(75, Math.min(maximum, height + event.clientY - next.clientY));
        });
    }
    stepQueue(step, event) {
        event.preventDefault();
        const frame = event.currentTarget.parentElement;
        this.queueHeight = Math.max(75, Math.min(frame.parentElement.clientHeight * .55, frame.offsetHeight + step));
    }
    togglePause() {
        if (!this.job || !this.canPause || this.job.signal.aborted) {
            return;
        }
        if (this.clock.paused) {
            this.clock.play();
        }
        else {
            this.clock.pause();
        }
    }
    get progressLabel() {
        if (!this.job || !this.batchTitle || this.transferError) {
            return this.transferStatus;
        }
        if (this.conflict) {
            return (0, language_1.t)('nameConflict') + ' · ' + this.conflict.existing.name;
        }
        if (this.transferStatus === (0, language_1.t)('extracting') || !this.canPause) {
            return this.transferStatus;
        }
        const status = this.clock.paused ? (0, language_1.t)('paused') :
            this.batchTotal ? (0, language_1.t)('processedCount', { completed: this.batchFinished, total: this.batchTotal }) : this.transferStatus;
        return this.batchTitle + ' · ' + status;
    }
    get parallelLimit() {
        const value = Number(localStorage.getItem('felwood-bridge.parallelLimit'));
        return this.parallelLimits.includes(value) ? value : 1;
    }
    set parallelLimit(value) {
        if (this.parallelLimits.includes(value)) {
            localStorage.setItem('felwood-bridge.parallelLimit', String(value));
        }
    }
    get canClearTransferHistory() {
        return !!this.previousBatches.length || (this.job ? this.rows.some(row => row.state !== (0, language_1.t)('transferring'))
            : !!(this.rows.length || this.waitingNames.length || this.transferStatus));
    }
    clearTransferHistory() {
        this.previousBatches = [];
        if (this.job) {
            this.rows = this.rows.filter(row => row.state === (0, language_1.t)('transferring'));
            return;
        }
        this.rows = [];
        this.waitingNames = [];
        this.transferError = this.transferStatus = this.batchTitle = '';
        this.retry = undefined;
    }
    folderProgress(source, target) {
        const prefix = this.connectionName(source) + ':';
        const destination = target ? this.connectionName(target) + ':' : '';
        return {
            parallelLimit: this.parallelLimit,
            planned: this.planFolder, wait: this.waitForResume,
            trackFile: (file, from, to) => {
                const row = {
                    name: file.name, size: file.size, bytes: 0, state: (0, language_1.t)('transferring'),
                    route: prefix + from + ' → ' + destination + to,
                };
                this.rows.unshift(row);
                this.view.detectChanges();
                return {
                    progress: (delta) => {
                        row.bytes += delta;
                        this.recordTotal(delta);
                    },
                    resized: (size) => { row.size = size; },
                    finish: (success) => {
                        row.state = success ? (0, language_1.t)('done') : this.job?.signal.aborted ? (0, language_1.t)('canceled') : (0, language_1.t)('error');
                        if (success) {
                            row.finished = this.finishTime();
                            if (this.batchFolders) {
                                this.batchFinished++;
                            }
                        }
                        this.view.detectChanges();
                    },
                };
            },
        };
    }
    beginRow(name, size, route) {
        this.finishRows((0, language_1.t)('done'));
        this.rows.unshift({ name, route, size, bytes: 0, state: (0, language_1.t)('transferring') });
        this.view.detectChanges();
    }
    finishRows(state) {
        const row = this.rows[0];
        if (row?.state === (0, language_1.t)('transferring')) {
            row.state = state;
            if (state === (0, language_1.t)('done')) {
                row.finished = this.finishTime();
            }
        }
    }
    conflictKey(event) {
        event.stopPropagation();
        if (event.key === 'Escape') {
            event.preventDefault();
            this.chooseConflict('cancel');
            return;
        }
        if (event.key !== 'Tab') {
            return;
        }
        const nodes = event.currentTarget.querySelectorAll('input,select,button');
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (event.target === (event.shiftKey ? first : last)) {
            event.preventDefault();
            const next = event.shiftKey ? last : first;
            next.focus();
        }
    }
    async askConflict(prompt, panel) {
        const previous = this.choices.get(prompt.kind);
        if (previous) {
            return previous;
        }
        this.menu = null;
        this.columnMenu = this.tabMenu = undefined;
        const idle = !this.rows.some(row => row.state === (0, language_1.t)('transferring')) && !this.clock.paused;
        if (idle) {
            this.clock.pause();
        }
        const choice = await new Promise(resolve => {
            this.conflict = { ...prompt, all: false, policy: 'replace', resolve };
            this.view.detectChanges();
            this.conflictDialog?.nativeElement.querySelector('.skip')?.focus({ preventScroll: true });
        });
        this.conflict = undefined;
        if (idle) {
            this.clock.play();
        }
        this.view.detectChanges();
        this.focusList(panel);
        return choice;
    }
    get navigationLocked() { return this.locked && (!this.batchBrowsing || !!this.conflict); }
    get rate() {
        const seconds = this.clock.seconds;
        return seconds > 0 ? (this.transferredBytes - this.restoredBytes) / seconds : 0;
    }
    get averageSpeed() {
        return (0, language_1.t)('speedPerSecond', { size: (0, files_1.formatSize)(this.rate) });
    }
    get timeLeft() {
        if (this.conflict || this.clock.paused || this.clock.seconds < .5 || this.transferredBytes <= this.restoredBytes) {
            return '';
        }
        return (0, transfer_view_1.estimate)(this.transferredBytes, this.expectedBytes, this.rate);
    }
    finishTime() { return this.timestamp.format(Date.now()); }
    completedStatus(message) {
        return message + ' · ' + this.finishTime();
    }
    startTransfer(message, expectedBytes) {
        this.job = new AbortController();
        this.transferError = '';
        this.transferStatus = message;
        this.restoredBytes = 0;
        if (this.rows.length) {
            this.previousBatches.unshift({ title: this.batchTitle || this.rows[0].name, rows: this.rows });
            this.previousBatches.length = Math.min(10, this.previousBatches.length);
        }
        this.clock = new transfer_view_1.TransferClock();
        this.canPause = this.batchFolders = false;
        this.batchTitle = '';
        this.batchTotal = this.batchFinished = 0;
        this.retry = undefined;
        const clock = this.clock;
        this.job.signal.addEventListener('abort', () => clock.play(), { once: true });
        this.transferredBytes = 0;
        this.expectedBytes = expectedBytes;
        this.choices.clear();
        this.rows = [];
        this.waitingNames = [];
    }
    recordTotal(delta) {
        this.transferredBytes += delta;
        if (Date.now() - this.lastPaint >= 100) {
            this.lastPaint = Date.now();
            this.view.detectChanges();
        }
    }
    cancelTransfer() {
        this.job?.abort();
        this.clock.play();
        this.conflict?.resolve('cancel');
    }
    chooseConflict(choice) {
        const prompt = this.conflict;
        if (!prompt) {
            return;
        }
        if (prompt.all && choice !== 'cancel') {
            this.choices.set(prompt.kind, choice);
        }
        prompt.resolve(choice);
    }
    isDirectory(panel) {
        return panel.files.some(f => f.name === panel.selected && f.isDirectory && !f.isSymlink);
    }
    toggleColumns(panel) {
        if (this.columnMenu === panel) {
            this.closeColumns(panel);
            return;
        }
        this.menu = null;
        this.tabMenu = undefined;
        this.activeSide = this.panels.indexOf(panel);
        this.columnMenu = panel;
        this.view.detectChanges();
        const menu = this.columnPopup.nativeElement;
        const button = this.fileLists.find(list => list.nativeElement.dataset.panel === String(panel.id))
            .nativeElement.closest('.session').querySelector('.column-button');
        const rect = button.getBoundingClientRect();
        this.columnX = Math.max(4, rect.right - menu.offsetWidth);
        this.columnY = Math.max(4, Math.min(rect.bottom, window.innerHeight - menu.offsetHeight - 4));
        menu.querySelector('input:enabled')?.focus({ preventScroll: true });
    }
    toggleColumn(key) {
        const layout = this.layouts[this.activeSide];
        layout.toggle(key);
        if (layout.hidden.has(key)) {
            for (const tab of this.connections[this.activeSide]) {
                if (tab.key === key) {
                    tab.sort('name');
                }
            }
        }
    }
    leaveColumns(event) {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
            this.columnMenu = undefined;
        }
    }
    closeColumns(panel) {
        this.columnMenu = undefined;
        this.focusList(panel);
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
        if (!this.navigationLocked) {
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
        if (this.shortcutIndex(e) >= 0 || this.navigationLocked || p.busy || e.isComposing) {
            return;
        }
        if (this.locked && e.key !== 'F5' && !(e.ctrlKey && e.altKey && e.code === 'KeyC') && (e.ctrlKey || e.altKey || e.metaKey || /^F\d+$/.test(e.key))) {
            return;
        }
        const key = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : e.key;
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
        if (shortcut === '⌃⌥E' || shortcut === '⌃⌥N') {
            e.preventDefault();
            e.stopPropagation();
            if (e.repeat) {
                return;
            }
            if (shortcut === '⌃⌥N') {
                this.newFolder(p);
            }
            else {
                const file = p.files.find(f => f.name === p.selected);
                if (file && !file.isDirectory) {
                    void this.openItem(p, file);
                }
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
            p.prefix = '';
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
            p.prefix += e.key.toLocaleLowerCase();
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
    async back(p, forward = false) {
        const stack = forward ? p.forward : p.history;
        const path = stack[stack.length - 1];
        if (path === undefined || p.busy || this.navigationLocked) {
            return;
        }
        const previous = p.directory;
        await this.openDirectory(p, path, false);
        if (p.directory === path) {
            if (forward) {
                p.forward.pop();
                p.history.push(previous);
            }
            else {
                p.history.pop();
                p.forward.push(previous);
            }
            this.recoveryStateChangedHint.next();
        }
    }
    async downloadForEditor(p, source, directory, file) {
        this.startTransfer((0, language_1.t)('downloadingForEditor', { name: file.name }), file.size);
        this.canPause = true;
        this.beginRow(file.name, file.size, this.connectionName(p) + ':' + (0, copy_1.child)(directory, file.name) + ' → ' + (0, language_1.t)('myComputer'));
        const row = this.rows[0];
        try {
            const local = await (0, local_1.editorDirectory)();
            const path = (0, copy_1.child)(local, file.name);
            row.route = this.connectionName(p) + ':' + (0, copy_1.child)(directory, file.name) + ' → ' + path;
            const check = () => {
                this.checkTransfer();
                if (source !== p.sftp) {
                    throw new Error((0, language_1.t)('connectionClosed'));
                }
            };
            check();
            await (0, copy_1.copyEntry)(source, directory, file, local_1.localFiles, local, file.name, check, undefined, {
                snapshot: true, adjustSize: this.adjustSize, progress: this.recordBytes, wait: this.waitForResume,
                begin: (_, size) => { row.size = size; },
                resized: size => { row.size = size; },
            });
            this.finishRows((0, language_1.t)('done'));
            this.transferStatus = this.completedStatus((0, language_1.t)('downloadReady', { name: file.name }));
            return path;
        }
        catch (error) {
            this.finishRows(this.job?.signal.aborted ? (0, language_1.t)('canceled') : (0, language_1.t)('error'));
            this.transferError = this.transferStatus = this.job?.signal.aborted ? (0, language_1.t)('canceled') : String(error);
            throw error;
        }
        finally {
            this.job = undefined;
            this.view.detectChanges();
        }
    }
    async openItem(p, f) {
        if ((!p.sftp && !(p.needsReconnect && f.isDirectory)) || (f.isDirectory ? this.navigationLocked : this.locked) || (!f.isSymlink && !(0, copy_1.copyable)(f))) {
            return;
        }
        if (!f.isSymlink && f.isDirectory) {
            await this.navigate(p, f.name);
            return;
        }
        if (!p.sftp) {
            return;
        }
        try {
            const source = p.sftp;
            let path = (0, copy_1.child)(p.directory, f.name);
            let directory = p.directory;
            const alias = f.name;
            if (f.isSymlink) {
                if (p.profileId) {
                    const session = p.tab?.sshSession;
                    if (!session?.open) {
                        throw new Error((0, language_1.t)('sshConnectionClosed'));
                    }
                    const result = await (0, remote_command_1.runChecked)(session.ssh, 'realpath -ze -- ' + (0, remote_command_1.quote)(path));
                    if (!result.startsWith('/') || !result.endsWith('\0')) {
                        throw new Error((0, language_1.t)('invalidFileName'));
                    }
                    path = result.slice(0, -1);
                    f = await source.stat(path);
                }
                else {
                    const resolved = await (0, local_1.resolveLocalLink)(path);
                    path = resolved.fullPath;
                    f = resolved;
                }
                if (source !== p.sftp || directory !== p.directory) {
                    return;
                }
                if (f.isDirectory) {
                    await this.navigate(p, alias);
                    return;
                }
                if (!(0, copy_1.copyable)(f)) {
                    throw new Error((0, language_1.t)('unsupportedItem') + path);
                }
                directory = path.slice(0, path.lastIndexOf('/')) || '/';
            }
            if (p.profileId) {
                const session = p.tab?.sshSession;
                if (!session?.open) {
                    throw new Error((0, language_1.t)('sshConnectionClosed'));
                }
                if (this.locked) {
                    return;
                }
                path = await this.downloadForEditor(p, source, directory, f);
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
            await (0, local_1.openEditor)(path, this.editorApplication);
        }
        catch (error) {
            p.errorStatus = p.status = String(error);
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
            this.transferError = this.transferStatus = (0, language_1.t)('notSaved') + String(error);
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
        if (this.navigationLocked || event.button !== 0) {
            return;
        }
        p.cancelSize();
        if (!event.shiftKey && !event.ctrlKey && !event.metaKey && p.marked.has(f.name) &&
            event.target?.closest?.('.drag-item')) {
            return;
        }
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
    startFolderDrag(p, file, event) {
        if (!event.dataTransfer || !p.sftp || this.locked || p.busy || !(0, copy_1.copyable)(file)) {
            event.preventDefault();
            return;
        }
        this.folderDrag = { panel: p, access: p.sftp, directory: p.directory, name: file.name, directoryItem: file.isDirectory };
        event.dataTransfer.effectAllowed = 'copyMove';
        event.dataTransfer.setData('application/x-felwood-item', file.name);
    }
    copyOver(p, event) {
        const drag = this.folderDrag;
        if (!drag || drag.panel === p || drag.access !== drag.panel.sftp || drag.directory !== drag.panel.directory ||
            !p.sftp || p.busy || this.locked || !this.panels.includes(p) || !this.panels.includes(drag.panel)) {
            return false;
        }
        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = 'copy';
        }
        drag.copyTo = p;
        drag.over = undefined;
        return true;
    }
    async dropCopy(p, event) {
        const drag = this.folderDrag;
        if (!drag || !this.copyOver(p, event)) {
            return;
        }
        this.folderDrag = undefined;
        if (!drag.panel.marked.has(drag.name)) {
            return;
        }
        await this.action(drag.panel, 'copy');
    }
    folderOver(p, target, event) {
        const drag = this.folderDrag;
        if (!drag || !drag.directoryItem || drag.panel !== p || drag.access !== p.sftp || drag.directory !== p.directory ||
            this.locked || p.busy || !target || target === drag.name || (target === '..' && p.directory === '/')) {
            return false;
        }
        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = 'move';
        }
        drag.over = target;
        return true;
    }
    async dropFolder(p, target, event) {
        const drag = this.folderDrag;
        if (!drag || !this.folderOver(p, target, event)) {
            return;
        }
        this.folderDrag = undefined;
        this.working = true;
        try {
            const from = (0, copy_1.child)(drag.directory, drag.name);
            const directory = (0, local_1.directoryPath)(drag.directory, target);
            const to = (0, copy_1.child)(directory, drag.name);
            const entries = await drag.access.readdir(directory);
            if (entries.some(entry => entry.name === drag.name)) {
                throw new Error((0, language_1.t)('destinationAlreadyExists'));
            }
            if (p.sftp !== drag.access || p.directory !== drag.directory) {
                throw new Error((0, language_1.t)('connectionClosed'));
            }
            if (drag.access === local_1.localFiles) {
                await (0, local_1.renameLocal)(from, to);
            }
            else {
                await drag.access.rename(from, to);
            }
            this.invalidateListings();
            await this.refresh(p);
        }
        catch (error) {
            p.errorStatus = p.status = error instanceof Error ? error.message : String(error);
        }
        finally {
            this.working = false;
            this.view.detectChanges();
        }
    }
    drag(p, f, event) {
        if (this.folderDrag) {
            return;
        }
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
        if (this.navigationLocked || p.busy || (!f && this.locked)) {
            return;
        }
        if (!f && (!p.sftp || event.target.closest('tr'))) {
            return;
        }
        if (f && !p.marked.has(f.name)) {
            p.marked = new Set([f.name]);
            p.anchor = p.selected = f.name;
            p.cancelSize();
        }
        this.menu = { panel: p, empty: !f, x: event.clientX, y: event.clientY };
        this.view.detectChanges();
        const element = this.contextMenus.first.nativeElement;
        this.menu.x = Math.max(0, Math.min(event.clientX, window.innerWidth - element.offsetWidth - 4));
        this.menu.y = Math.max(0, Math.min(event.clientY, window.innerHeight - element.offsetHeight - 4));
        element.querySelector('button')?.focus();
    }
    disabledReason(p, kind) {
        if (kind === 'copyTar') {
            if (!p.files.some(file => p.marked.has(file.name) && file.isDirectory && !file.isSymlink)) {
                return (0, language_1.t)('chooseAFolder');
            }
            kind = 'copy';
        }
        if (p.busy || (this.locked && (this.navigationLocked || kind !== 'copy' || this.job?.signal.aborted))) {
            return (0, language_1.t)('operationBusy');
        }
        if (!p.sftp) {
            return (0, language_1.t)('connectSource');
        }
        if (!p.marked.size || (kind === 'rename' && p.marked.size !== 1)) {
            return (0, language_1.t)('selectItems');
        }
        if (kind === 'extract' && p.files.some(f => p.marked.has(f.name) &&
            (f.isDirectory || !(0, copy_1.copyable)(f) || !(0, pane_archive_1.supportedArchive)(f.name)))) {
            return (0, language_1.t)('selectArchive');
        }
        if (['copy', 'move'].includes(kind) && !this.panels[1 - this.panels.indexOf(p)]?.sftp) {
            return (0, language_1.t)('connectDestination');
        }
        return '';
    }
    unavailable(p, kind) {
        return !!this.disabledReason(p, kind);
    }
    showTarOptions(open) {
        if (!this.menu) {
            return;
        }
        this.menu.tarOptions = open;
        this.view.detectChanges();
        this.contextMenus.first.nativeElement.querySelector(open ? '.tar-folder' : '.tar-options')?.focus();
    }
    choose(p, kind, tarOutput = 'folder') {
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
        if (kind === 'archive' || kind === 'extract') {
            const names = [...p.marked];
            const name = kind === 'extract' ? (0, pane_archive_1.archiveStem)(names[0]) || 'unpacked' : (names.length === 1 ? names[0] : 'archive') + '.tar.gz';
            this.pending = { panel: p, kind, names, name, directory: p.directory, access: p.sftp };
        }
        else if (kind === 'rename' || kind === 'delete') {
            this.pending = { panel: p, kind, names: [...p.marked], name: [...p.marked][0], directory: p.directory, access: p.sftp };
        }
        else {
            void this.action(p, kind, tarOutput);
        }
    }
    newFolder(p, kind = 'mkdir') {
        if (!p.sftp || p.busy || this.locked) {
            return;
        }
        this.menu = null;
        this.pending = { panel: p, kind, names: [], name: '', directory: p.directory, access: p.sftp };
        this.view.detectChanges();
        this.nameInput?.nativeElement.focus();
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
            if (d.kind === 'archive' || d.kind === 'extract') {
                const client = p.tab?.sshSession?.ssh;
                if (p.profileId && !client) {
                    throw new Error((0, language_1.t)('sshConnectionClosed'));
                }
                const output = d.kind === 'archive' && !/\.tar\.gz$/i.test(d.name) ? d.name + '.tar.gz' : d.name;
                (0, copy_1.child)(d.directory, output);
                this.transferStatus = (0, language_1.t)(d.kind === 'archive' ? 'archiving' : 'extracting');
                this.view.detectChanges();
                await (0, pane_archive_1.runPaneArchive)(client, d.directory, d.kind, output, d.names);
                this.transferStatus = this.completedStatus(d.kind === 'extract' && d.names.length > 1
                    ? (0, language_1.t)('extractedCount', { count: d.names.length }) : (0, language_1.t)('done') + ' · ' + output);
            }
            else if (d.kind === 'file') {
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
            this.transferError = this.transferStatus = String(error);
        }
        finally {
            this.invalidateListings();
            await this.refresh(p);
            this.working = false;
            this.job = undefined;
        }
    }
    invalidateDestination(access, directory) {
        const profile = this.panels.find(panel => panel.sftp === access)?.profileId;
        for (const panel of this.connections.flat()) {
            if (panel.sftp !== access && (!profile || profile !== panel.profileId)) {
                continue;
            }
            panel.listings.delete(directory);
        }
    }
    invalidateListings() {
        for (const panel of this.connections.flat()) {
            panel.listings.clear();
        }
    }
    async refresh(p, manual = false) {
        const access = p.sftp;
        const directory = p.directory;
        if (manual && !p.busy && this.lostConnection(p)) {
            await this.openDirectory(p, directory);
            return;
        }
        if (!access || (manual && p.refreshing)) {
            return;
        }
        const revision = ++p.refreshRevision;
        const showFeedback = manual || p.refreshing;
        const current = () => revision === p.refreshRevision && access === p.sftp && directory === p.directory;
        if (showFeedback) {
            p.refreshing = true;
            p.status = '';
            this.view.detectChanges();
        }
        try {
            const entries = await access.readdir(directory);
            if (!current()) {
                return;
            }
            p.rememberListing(directory, entries);
            p.files = entries;
            p.status = showFeedback ? this.completedStatus((0, language_1.t)('listingUpdated')) : '';
        }
        catch (error) {
            if (manual && revision === p.refreshRevision && directory === p.directory && !p.busy && this.lostConnection(p, error)) {
                await this.recoverDirectory(p, directory, false);
            }
            else if (current()) {
                p.errorStatus = p.status = String(error);
            }
        }
        finally {
            if (current() && showFeedback) {
                p.refreshing = false;
                this.view.detectChanges();
            }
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
                p.errorStatus = p.status = String(error);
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
                p.errorStatus = p.status = String(error);
            }
        }
    }
    async action(p, kind, tarOutput = 'folder') {
        if (this.unavailable(p, kind) || !p.sftp) {
            return;
        }
        const access = p.sftp;
        const directory = p.directory;
        const index = this.panels.indexOf(p);
        const names = [...p.marked];
        const selected = p.files.filter(file => p.marked.has(file.name));
        const other = this.panels[1 - index];
        const target = kind === 'download' ? local_1.localFiles : other.sftp;
        const destination = kind === 'download' ? (0, local_1.directoryPath)((0, local_1.homeDirectory)(), 'Downloads') : other.directory;
        const forceTar = kind === 'copyTar';
        if (forceTar) {
            kind = 'copy';
        }
        const run = () => this.runBatch(p, kind, access, directory, names, selected, other, target, destination, forceTar ? tarOutput : undefined);
        if (this.job) {
            this.queuedCopies.push({ label: names.join(', ') + (forceTar ? ' (tar)' : '') + ' → ' + this.connectionName(other) + ':' + destination, run });
            return;
        }
        await this.runQueue(run);
    }
    async runQueue(run) {
        await run();
        while (this.queuedCopies.length && !this.transferError) {
            await this.queuedCopies.shift().run();
        }
        if (this.transferError) {
            this.waitingNames.push(...this.queuedCopies.splice(0).map(item => item.label));
        }
        this.view.detectChanges();
    }
    async runBatch(p, kind, access, directory, names, selected, other, target, destination, tarOutput) {
        const index = this.panels.indexOf(p);
        const total = selected.some(file => file.isDirectory) ? undefined : selected.reduce((sum, file) => sum + file.size, 0);
        this.startTransfer(kind === 'download' ? (0, language_1.t)('downloadingSelection', { count: names.length }) : (0, language_1.t)('preparingTransfer'), total);
        this.batchBrowsing = kind !== 'move';
        this.canPause = this.batchBrowsing;
        const sourceName = this.connectionName(p);
        const targetName = kind === 'download' ? (0, language_1.t)('myComputer') : this.connectionName(other);
        const route = (0, transfer_view_1.routeLabel)(p.profileId ? sourceName : '', directory) + ' → ' +
            (0, transfer_view_1.routeLabel)(kind !== 'download' && other.profileId ? targetName : '', destination);
        this.batchTitle = route + (tarOutput ? ' (tar)' : '');
        this.batchTotal = names.length;
        this.batchFolders = names.length === 1 && !!selected[0]?.isDirectory;
        const pending = new Set(names);
        const complete = (name) => {
            pending.delete(name);
            if (!this.batchFolders || this.expectedBytes === undefined) {
                this.batchFinished++;
            }
        };
        const sourceId = p.profileId, targetId = other.profileId;
        this.waitingNames = names.slice();
        this.view.detectChanges();
        let skipped = 0;
        this.working = true;
        let completed = 0;
        const active = new Set();
        const reserved = new Set(names);
        const limit = this.parallelLimit;
        let failure;
        let dirty = false;
        let nextRefresh = 0;
        let refreshing;
        const written = () => {
            if (!target) {
                return;
            }
            this.invalidateDestination(target, destination);
            dirty = true;
            if (other.sftp === target && other.directory === destination && !refreshing && Date.now() >= nextRefresh) {
                dirty = false;
                nextRefresh = Date.now() + 300;
                refreshing = this.refresh(other).finally(() => { refreshing = undefined; });
            }
        };
        try {
            if (!target) {
                throw new Error((0, language_1.t)('connectionClosed'));
            }
            const entries = new Map((await target.readdir(destination)).map(entry => [entry.name, entry]));
            const byName = new Map(selected.map(file => [file.name, file]));
            for (const name of names) {
                // Встроенный Zone.js в Tabby перебирает задачи по длине массива.
                if (active.size >= limit) {
                    await Promise.race([...active]);
                }
                if (this.clock.paused) {
                    await this.waitForResume();
                }
                if (failure) {
                    throw failure;
                }
                const file = byName.get(name);
                if (!file || !(0, copy_1.copyable)(file)) {
                    throw new Error((0, language_1.t)('unsupportedItem') + name);
                }
                if (file.isDirectory) {
                    await Promise.all([...active]);
                    if (failure) {
                        throw failure;
                    }
                }
                const check = () => { this.checkTransfer(); if (p.sftp !== access || (kind !== 'download' && other.sftp !== target) || index < 0) {
                    throw new Error((0, language_1.t)('connectionClosed'));
                } };
                check();
                const keepTar = file.isDirectory && (tarOutput === 'archive' || tarOutput === 'both');
                const extract = !keepTar || tarOutput !== 'archive';
                const folderConflict = extract && entries.get(name);
                const existing = folderConflict || (keepTar && entries.get(name + '.tar'));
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
                    const samePath = sameHost && sourcePath === (0, copy_1.child)(destination, existing.name);
                    const canReplace = !samePath && (0, copy_1.copyable)(existing) && (keepTar
                        ? !folderConflict && !existing.isDirectory
                        : file.isDirectory === existing.isDirectory);
                    check();
                    const conflictKind = !canReplace ? 'incompatible' : keepTar ? 'archive' : file.isDirectory ? 'folder' : 'file';
                    const taken = (value) => reserved.has(value) || entries.has(value);
                    const nextName = (0, transfer_view_1.alternativeName)(name, file.isDirectory, candidate => (extract && taken(candidate)) || (keepTar && taken(candidate + '.tar')));
                    const alternative = !keepTar ? nextName : (extract ? nextName + ' + ' : '') + nextName + '.tar';
                    const path = (0, copy_1.child)(destination, existing.name);
                    const current = async (side, folder, item) => {
                        const live = side.stat ? await side.stat((0, copy_1.child)(folder, item.name))
                            : (await side.readdir(folder)).find(f => f.name === item.name);
                        if (!live || !(0, copy_1.copyable)(live) || live.isDirectory) {
                            throw new Error((0, language_1.t)('sourceChanged'));
                        }
                        return live;
                    };
                    const sourceFile = conflictKind === 'file' && !this.choices.has('file')
                        ? await current(access, directory, file) : file;
                    check();
                    const policy = await this.askConflict({
                        path, kind: conflictKind, canReplace, alternative, file: sourceFile, existing,
                        source: this.connectionName(p) + ' · ' + sourcePath,
                        destination: (kind === 'download' ? (0, language_1.t)('myComputer') : this.connectionName(other)) + ' · ' + path,
                    }, p);
                    check();
                    const choice = policy === 'newer' || policy === 'differentSize'
                        ? (0, transfer_view_1.evaluatePolicy)(policy, await current(access, directory, file), await current(target, destination, existing))
                        : policy;
                    check();
                    if (choice === 'cancel') {
                        this.job?.abort();
                        throw new Error((0, language_1.t)('transferCanceled'));
                    }
                    if (choice === 'skip') {
                        if (this.expectedBytes !== undefined) {
                            this.expectedBytes -= file.size;
                        }
                        this.waitingNames.shift();
                        this.rows.unshift({ name, route: destination, size: file.size, bytes: 0, state: (0, language_1.t)('skippedItem') });
                        complete(name);
                        skipped++;
                        continue;
                    }
                    if (choice === 'rename') {
                        output = nextName;
                        if (extract) {
                            reserved.add(output);
                        }
                        if (keepTar) {
                            reserved.add(output + '.tar');
                        }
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
                this.waitingNames.shift();
                if (kind === 'move' && !replace && access === local_1.localFiles && target === local_1.localFiles &&
                    await (0, move_1.moveLocalExclusive)(sourcePath, (0, copy_1.child)(destination, output))) {
                    this.rows.unshift({ name, route: sourcePath + ' → ' + (0, copy_1.child)(destination, output),
                        size: 0, bytes: 0, state: (0, language_1.t)('done'), finished: this.finishTime() });
                    completed++;
                    complete(name);
                    written();
                    continue;
                }
                if (!file.isDirectory && kind !== 'move') {
                    const row = { name, route: sourceName + ':' + sourcePath + ' → ' + targetName + ':' + (0, copy_1.child)(destination, output),
                        size: file.size, bytes: 0, state: (0, language_1.t)('transferring') };
                    this.rows.unshift(row);
                    this.view.detectChanges();
                    const options = {
                        wait: this.waitForResume,
                        snapshot: true, destinationChecked: true, signal: this.job.signal, adjustSize: this.adjustSize, replace,
                        resized: (size) => { row.size = size; },
                        begin: (_, size) => { row.size = size; },
                        restored: (bytes) => { row.bytes += bytes; this.restoredBytes += bytes; this.transferredBytes += bytes; },
                        progress: (delta) => { row.bytes += delta; this.recordTotal(delta); },
                    };
                    const outputPath = (0, copy_1.child)(destination, output);
                    const key = JSON.stringify([p.profileId, sourcePath, outputPath]);
                    const transfer = sourceSession?.ssh && target === local_1.localFiles
                        ? (0, resume_download_1.resumeDownload)(this.downloads, key, access, sourceSession.ssh, sourcePath, outputPath, file.size, this.checkTransfer, options)
                        : (0, copy_1.copyEntry)(access, directory, file, target, destination, output, () => {
                            check();
                            if (kind !== 'download' && other.sftp !== target) {
                                throw new Error((0, language_1.t)('connectionClosed'));
                            }
                        }, undefined, options);
                    const task = transfer.then(() => {
                        row.state = (0, language_1.t)('done');
                        row.finished = this.finishTime();
                        completed++;
                        complete(name);
                        written();
                    }).catch(error => {
                        row.state = this.job?.signal.aborted ? (0, language_1.t)('canceled') : (0, language_1.t)('error');
                        failure ?? (failure = new Error(name + ' · ' + String(error) + (this.downloads.has(key) ? ' · ' + (0, language_1.t)('retryDownload') : '')));
                    }).finally(() => { active.delete(task); this.view.detectChanges(); });
                    active.add(task);
                    continue;
                }
                if (kind === 'download') {
                    await (0, copy_1.copyEntry)(access, directory, file, local_1.localFiles, destination, output, check, undefined, { snapshot: true, adjustSize: this.adjustSize, ...this.folderProgress(p), replace });
                    written();
                }
                else {
                    const snapshot = kind === 'move' ? await (0, files_1.inventory)(access, directory, [file], check) : [];
                    check();
                    if (await this.copySelected(index, output, tarOutput ? true : undefined, replace, kind !== 'move', { file, directory, destination, tarOutput }) === undefined) {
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
                        this.transferStatus = (0, language_1.t)('verifyingMove', { name });
                        this.view.detectChanges();
                        await (0, move_1.removeCopiedTree)(access, target, snapshot, (0, copy_1.child)(destination, output), check);
                    }
                }
                this.finishRows((0, language_1.t)('done'));
                complete(name);
                completed++;
            }
            await Promise.all([...active]);
            if (failure) {
                throw failure;
            }
            this.transferStatus = this.completedStatus((kind === 'download' ? (0, language_1.t)('downloadedToDownloads') : (0, language_1.t)('processed')) + completed + (skipped ? (0, language_1.t)('skipped') + skipped : ''));
        }
        catch (error) {
            this.clock.play();
            await Promise.all([...active]);
            this.finishRows(this.job?.signal.aborted ? (0, language_1.t)('canceled') : (0, language_1.t)('error'));
            this.transferError = this.transferStatus = (0, language_1.t)('processedCount', { completed, total: names.length }) + '. ' +
                (error instanceof Error ? error.message : String(error));
            if (kind !== 'move' && pending.size) {
                this.retry = async () => {
                    if (this.locked) {
                        return;
                    }
                    if (this.panels[index] !== p || p.profileId !== sourceId || !p.sftp || p.directory !== directory ||
                        (kind !== 'download' && (this.panels[1 - index] !== other || other.profileId !== targetId ||
                            !other.sftp || other.directory !== destination))) {
                        this.transferError = this.transferStatus = (0, language_1.t)('returnToRoute', { route });
                        return;
                    }
                    const retryTarget = kind === 'download' ? local_1.localFiles : other.sftp;
                    const retrySource = p.sftp;
                    await this.runQueue(() => this.runBatch(p, kind, retrySource, directory, [...pending], selected.filter(file => pending.has(file.name)), other, retryTarget, destination, tarOutput));
                };
            }
        }
        finally {
            await refreshing;
            if (dirty && target) {
                this.invalidateDestination(target, destination);
                if (other.sftp === target && other.directory === destination) {
                    await this.refresh(other);
                }
            }
            if (kind === 'move') {
                p.listings.clear();
                await this.refresh(p);
            }
            this.batchBrowsing = false;
            this.working = false;
            this.job = undefined;
            this.view.detectChanges();
        }
    }
    endpoint(panel) {
        if (panel.sftp === local_1.localFiles) {
            return null;
        }
        const session = panel.tab?.sshSession;
        if (!session?.open) {
            throw new Error((0, language_1.t)('sshConnectionClosed'));
        }
        return session.ssh;
    }
    async copySelected(index, name, archiveOverride, replace, snapshot = true, batch) {
        const source = this.panels[index];
        const target = this.panels[1 - index];
        const file = batch?.file ?? source.files.find(entry => entry.name === source.selected);
        if (this.copying || !source.sftp || !target.sftp || !file) {
            return;
        }
        const directory = batch?.directory ?? source.directory;
        const destination = batch?.destination ?? target.directory;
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
            const preferred = archiveOverride === undefined ? this.mode : (archiveOverride ? 'tar' : 'sftp');
            const plan = file.isDirectory && preferred === 'auto'
                ? await (0, copy_1.inspectTree)(from, directory, file, destination, name ?? file.name, check, true)
                : undefined;
            check();
            const tarOutput = batch?.tarOutput ?? 'folder';
            const archive = file.isDirectory && (preferred === 'tar' || (plan && (plan.hasLinks || (remotePair && (0, copy_1.preferArchive)(plan)))));
            this.transferStatus = archive ? (0, language_1.t)('copyingVia') + 'tar'
                : from === local_1.localFiles && to === local_1.localFiles ? (0, language_1.t)('copying') : (0, language_1.t)('copyingVia') + 'SFTP';
            let bytes;
            if (archive) {
                if (this.batchTitle && !this.batchTitle.endsWith(' (tar)')) {
                    this.batchTitle += ' (tar)';
                }
                const output = name ?? file.name;
                const finalPath = (0, copy_1.child)(destination, output);
                const archivePath = tarOutput === 'folder' ? '' : finalPath + '.tar';
                const title = tarOutput === 'folder' ? output + ' (tar)' : tarOutput === 'both' ? output + ' + ' + output + '.tar' : output + '.tar';
                this.beginRow(title, 0, this.connectionName(source) + ':' + (0, copy_1.child)(directory, file.name) + ' → ' + this.connectionName(target) + ':' + destination);
                const merge = tarOutput === 'folder' && replace;
                const verifyDestination = async () => {
                    const listing = await to.readdir(destination);
                    const folder = listing.find(f => f.name === output);
                    if (merge && (!folder?.isDirectory || folder.isSymlink)) {
                        throw new Error((0, language_1.t)('destinationIsNotAFolder') + finalPath);
                    }
                    if ((!merge && tarOutput !== 'archive' && folder) ||
                        (archivePath && !replace && listing.some(f => f.name === output + '.tar'))) {
                        throw new Error((0, language_1.t)('destinationAlreadyExists'));
                    }
                };
                await verifyDestination();
                const token = '.felwood-bridge-' + crypto.randomUUID();
                const staging = (0, copy_1.child)(destination, token);
                const partial = archivePath ? (0, copy_1.child)(staging, 'archive.tar') : '';
                let saved = false;
                const endpoints = [this.endpoint(source), this.endpoint(target)];
                const controller = this.job;
                const subscriptions = [from, to].map(session => session.closed$?.subscribe(() => controller.abort()));
                try {
                    await to.mkdir(staging);
                    try {
                        bytes = await (0, archive_1.transferArchive)(endpoints[0], endpoints[1], (0, copy_1.child)(directory, file.name), staging, token, controller.signal, this.recordBytes, partial, this.waitForResume);
                        check();
                        if (archivePath) {
                            const written = (await to.readdir(staging)).find(f => f.name === 'archive.tar');
                            if (!written || written.size !== bytes || !(0, copy_1.copyable)(written) || written.isDirectory) {
                                throw new Error((0, language_1.t)('tarSaveFailed'));
                            }
                            check();
                            if (replace) {
                                await replace(partial, archivePath);
                            }
                            else {
                                await to.rename(partial, archivePath);
                            }
                            saved = true;
                            if (tarOutput === 'both') {
                                this.canPause = false;
                                this.transferStatus = (0, language_1.t)('extracting');
                                this.view.detectChanges();
                                await (0, archive_1.extractSavedArchive)(endpoints[1], archivePath, staging, controller.signal);
                                this.canPause = this.batchBrowsing;
                                check();
                            }
                        }
                        if (tarOutput === 'archive') {
                            await to.rmdir(staging);
                        }
                        else if (merge) {
                            await verifyDestination();
                            await (0, archive_1.mergeStagedArchive)(to, staging, finalPath, merge, check);
                        }
                        else if (to === local_1.localFiles) {
                            if ((await to.readdir(destination)).some(entry => entry.name === output)) {
                                throw new Error((0, language_1.t)('destinationAlreadyExists'));
                            }
                            await (0, local_1.renameLocal)(staging, finalPath);
                        }
                        else {
                            await to.rename(staging, finalPath);
                        }
                    }
                    catch (error) {
                        let message = error instanceof Error ? error.message : String(error);
                        if (saved) {
                            message += ' · ' + (0, language_1.t)('tarSaved', { path: archivePath });
                            target.listings.clear();
                            if (target.sftp === to && target.directory === destination) {
                                await this.refresh(target);
                            }
                        }
                        else if (partial) {
                            await to.unlink(partial).catch(() => { });
                        }
                        try {
                            await to.rmdir(staging);
                        }
                        catch {
                            throw new Error(message + (0, language_1.t)('workingFolderAtDestination') + staging);
                        }
                        throw new Error(message);
                    }
                }
                finally {
                    subscriptions.forEach(subscription => subscription?.unsubscribe());
                }
            }
            else {
                bytes = await (0, copy_1.copyEntry)(from, directory, file, to, destination, name ?? file.name, check, plan, { snapshot, preserveMode: !snapshot, adjustSize: this.adjustSize, replace,
                    ...(file.isDirectory ? this.folderProgress(source, target) : { progress: this.recordBytes,
                        begin: (n, size, from, to) => this.beginRow(n, size, this.connectionName(source) + ':' + from + ' → ' + this.connectionName(target) + ':' + to) }),
                });
            }
            this.transferStatus = (archive ? (0, language_1.t)('archiveBytesTransferred') : (remotePair ? (0, language_1.t)('bytesCopiedViaSftp') : (0, language_1.t)('bytesCopied'))) + bytes;
            this.invalidateDestination(to, destination);
            if (file.isDirectory) {
                target.listings.clear();
            }
            if (target.sftp === to && target.directory === destination) {
                await this.refresh(target);
                this.view.detectChanges();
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
        try {
            localStorage.setItem(lastClosedPanesKey, JSON.stringify(this.snapshotPanes()));
        }
        catch (error) {
            console.warn('Felwood Bridge: could not save closed tabs', error);
        }
        clearTimeout(this.editTimer);
        for (const doc of this.edited) {
            doc.stop();
        }
        this.edited.length = 0;
        this.cancelTransfer();
        for (const stage of this.downloads.values()) {
            void (0, resume_download_1.discardDownload)(stage).catch(console.warn);
        }
        this.downloads.clear();
        for (const panel of this.connections.flat()) {
            panel.reset();
        }
        super.destroy(skipDestroyedEvent);
    }
};
__decorate([
    (0, core_1.ViewChild)('nameInput')
], BridgeTab.prototype, "nameInput", void 0);
__decorate([
    (0, core_1.ViewChildren)('fileList')
], BridgeTab.prototype, "fileLists", void 0);
__decorate([
    (0, core_1.ViewChildren)('terminalHost', { read: core_1.ViewContainerRef })
], BridgeTab.prototype, "terminalHosts", void 0);
__decorate([
    (0, core_1.ViewChildren)('contextMenu')
], BridgeTab.prototype, "contextMenus", void 0);
__decorate([
    (0, core_1.ViewChild)('conflictDialog')
], BridgeTab.prototype, "conflictDialog", void 0);
__decorate([
    (0, core_1.ViewChild)('columnPopup')
], BridgeTab.prototype, "columnPopup", void 0);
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
    async recover(token) {
        return { type: BridgeTab, inputs: { savedPanes: token.panes } };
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
                click: () => {
                    let panes;
                    try {
                        panes = JSON.parse(localStorage.getItem(lastClosedPanesKey) ?? 'null');
                    }
                    catch (error) {
                        console.warn('Felwood Bridge: could not read closed tabs', error);
                    }
                    return this.application.openNewTab({ type: BridgeTab, inputs: { savedPanes: panes } });
                } }];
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
        imports: [common_1.CommonModule], declarations: [BridgeTab, FilePartsPipe],
        providers: [
            { provide: tabby_core_1.ToolbarButtonProvider, useClass: BridgeButton, multi: true },
            { provide: tabby_core_1.TabRecoveryProvider, useClass: BridgeRecovery, multi: true },
        ],
    })
], BridgeModule);
exports.default = BridgeModule;
