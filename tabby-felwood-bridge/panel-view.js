"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.styles = exports.template = void 0;
exports.template = `
<div class="panels" [style.--split]="paneSplit + '%'" (click)="menu=null;tabMenu=undefined;columnMenu=undefined">
<section *ngFor="let group of connections; index as i" [class.active-side]="activeSide===i" (focusin)="activeSide=i" (mousedown)="activeSide=i" (keydown)="connectionKey(i,$event)" (keydown.shift.tab)="switchPanel(i,$event)">
 <div class="tabs" (dragover)="draggingTab && $event.preventDefault()" (drop)="dropTab(i,null,$event)" [attr.aria-label]="t('panelConnections')">
  <div class="connection-tab" *ngFor="let tab of group; index as n" [class.current]="tab===panels[i]" [style.--tab-color]="tabColor(tab)"
   (contextmenu)="openTabMenu(i,tab,$event)" (drop)="dropTab(i,tab,$event)">
   <button class="tab-select" [attr.aria-pressed]="tab===panels[i]" [disabled]="locked" [draggable]="!locked" (dragstart)="startTabDrag(tab,$event)" (dragend)="draggingTab=undefined"
    [title]="connectionName(tab) + (n<9?' · Fn+'+(n+1)+' / Ctrl+'+(n+1):'')" (click)="activate(i,tab,true)">
    <b [class.online]="tab.sftp"></b><span>{{connectionName(tab)}}</span> <sup *ngIf="n<9">{{n+1}}</sup></button>
   <button class="tab-close" [title]="t('closeConnection')+' · '+connectionName(tab)" [attr.aria-label]="t('closeConnection')+' '+connectionName(tab)" [disabled]="locked" (click)="closeConnection(i,tab)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8m0-8-8 8"/></svg></button>
  </div>
  <button [attr.aria-label]="t('addConnection')" title="{{t('addConnection')}}" [disabled]="locked" (click)="chooseConnection(panels[i],true)">＋</button>
 </div>
 <div class="session" *ngFor="let p of group" [hidden]="panels[i]!==p">
 <div class="bar">
  <button class="connection" [attr.aria-label]="t('chooseConnection')" [title]="connectionName(p)" [disabled]="locked" (click)="chooseConnection(p)"><span>{{t('server')}}</span><i class="fas fa-server" aria-hidden="true"></i> ▾</button>
  <span class="toolbar-divider"></span>
  <button [attr.aria-label]="t('homeRoot')" title="{{t('homeRoot')}}" [disabled]="p.busy || navigationLocked" (click)="navigate(p,'/')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 9-8 9 8M5 10v10h5v-6h4v6h5V10"/></svg></button>
  <button title="{{t('refreshListing')}}" [attr.aria-label]="t('refreshListing')" [disabled]="(!p.sftp && !p.needsReconnect) || p.busy || p.refreshing || navigationLocked" (click)="refresh(p,true)">
   <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5m-4 5a8 8 0 0 0 14 4l3-3m0 5v-5h-5"/></svg>
  </button>
  <button title="{{t('newFile')}}" [attr.aria-label]="t('newFile')" [disabled]="!p.sftp || p.busy || locked" (click)="newFolder(p,'file')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h9l5 5v13H5z M14 3v6h5 M9 15h6m-3-3v6"/></svg></button>
  <button title="{{t('newFolder')}} · ⌃⌥N" [attr.aria-label]="t('newFolder')" [disabled]="!p.sftp || p.busy || locked" (click)="newFolder(p)">
   <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h7l2 2h9v12H3z M12 10v7m-3.5-3.5h7"/></svg>
  </button>
  <button class="back" [attr.aria-label]="t('back')" title="{{t('back')}}" [disabled]="!p.history.length || p.busy || navigationLocked" (click)="back(p)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12H3m8-8-8 8 8 8"/></svg></button>
  <button class="forward" [attr.aria-label]="t('forward')" [title]="t('forward')" [disabled]="!p.forward.length || p.busy || navigationLocked" (click)="back(p,true)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18m-8-8 8 8-8 8"/></svg></button>
 <div class="path" [class.segmented]="(p.sftp || p.needsReconnect) && !p.busy">
  <input #pathInput [attr.aria-label]="t('folder')" [value]="p.draft" [disabled]="p.busy || navigationLocked" autocomplete="off"
    (input)="p.edit(pathInput.value)" (keydown)="pathKey(p,$event)" (blur)="p.edit(p.draft)">
  <nav *ngIf="(p.sftp || p.needsReconnect) && !p.busy" [attr.aria-label]="t('pathSegments')"><span class="crumbs"><button *ngFor="let c of crumbs(p);trackBy: crumbPath;index as n"
    [disabled]="navigationLocked" (click)="openCrumb(p,c.path)">{{n && c.path!==('/'+c.label)?'/':''}}{{c.label}}</button></span></nav>
  <button class="pin-path" *ngIf="p.sftp" [class.pinned]="p.pinned" [disabled]="p.busy || navigationLocked" (click)="pin(p)"
   [attr.aria-pressed]="p.pinned" [attr.aria-label]="p.pinned?t('unpin'):t('pin')" [title]="p.pinned?t('unpin'):t('pin')">{{p.pinned?'★':'☆'}}</button>
  <label class="frequent-paths" [title]="t('frequentPaths')">▾
   <select #frequent [attr.aria-label]="t('frequentPaths')" [disabled]="!p.sftp || p.busy || navigationLocked"
     (focus)="updateFrequentPaths(p)" (change)="openCrumb(p,frequent.value);frequent.selectedIndex=0">
    <option value="" disabled selected>{{t('frequentPaths')}}</option>
    <optgroup *ngIf="p.favorites.length" [label]="t('favorites')"><option *ngFor="let path of p.favorites" [value]="path">★ {{path}}</option></optgroup>
    <optgroup *ngIf="p.frequentPaths.length" [label]="t('frequentPaths')"><option *ngFor="let path of p.frequentPaths" [value]="path">{{path}}</option></optgroup>
   </select>
  </label>
  <div class="popup" *ngIf="p.suggestions.length">
   <button *ngFor="let path of p.suggestions; index as n" [class.on]="n===p.activeSuggestion"
     (mousedown)="$event.preventDefault()" (click)="p.edit(path);pathInput.focus()">{{path}}</button>
  </div>
 </div>
 </div>
 <div class="filter-bar">
 <input class="name-filter" type="search" #nameFilter [value]="p.filter" [placeholder]="t('nameFilter')" [attr.aria-label]="t('nameFilter')" (input)="p.applyFilter(nameFilter.value)">
 <button class="view-mode" *ngIf="compare" (click)="compare=false" [title]="t('compareFolders')">{{t('compare')}} ×</button>
 <button class="view-mode" *ngIf="linkedRoots" (click)="toggleLink()" [title]="t('linkedNavigation')">{{t('linked')}} ×</button>
 <button class="column-button" [title]="t('viewOptions')" [attr.aria-label]="t('viewOptions')" [attr.aria-expanded]="columnMenu===p" (click)="$event.stopPropagation();toggleColumns(p)"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 4v16m6-16v16"/></svg></button>
 </div>
 <div class="file-area">

 <div *ngIf="p.opening || p.refreshing" class="loading" role="status"><span aria-hidden="true"></span>{{p.refreshing ? t('refreshingDirectory') : t('opening')}} {{p.opening || p.directory}}…</div>
 <div #fileList class="scroll" [class.copy-to]="folderDrag?.copyTo===p" (dragover)="copyOver(p,$event);true"
   (dragleave)="folderDrag && !$any($event.currentTarget).contains($event.relatedTarget) && (folderDrag.copyTo=undefined)"
   (drop)="dropCopy(p,$event)" (contextmenu)="showMenu(p,null,$event)" [attr.data-panel]="p.id" [attr.aria-busy]="!!p.opening || p.refreshing" tabindex="0" [attr.aria-label]="t('fileList')" (keydown)="listKey(p,$event)"><table [style.min-width.px]="layouts[i].minimumWidth">
  <colgroup><col *ngFor="let c of layouts[i].visible" [style.width.px]="c.key==='name'?null:layouts[i].widths[c.key]"></colgroup>
  <thead (contextmenu)="$event.preventDefault();$event.stopPropagation();toggleColumns(p)"><tr><th *ngFor="let c of layouts[i].visible" [attr.aria-sort]="p.key===c.key?(p.direction===1?'ascending':'descending'):null">
   <span *ngIf="c.key!=='name'" class="col-grip" role="separator" aria-orientation="vertical" tabindex="0"
     [attr.aria-label]="t('resizeColumn')+' · '+c.title" [attr.aria-valuenow]="layouts[i].widths[c.key]" [title]="t('resizeColumn')"
     (pointerdown)="layouts[i].resize(c.key,$event)" (keydown)="layouts[i].step(c.key,$event)"></span><button (click)="p.sort(c.key)">{{c.title}} {{p.key===c.key?(p.direction===1?'▴':'▾'):''}}</button></th></tr></thead>
  <tbody><tr *ngIf="p.sftp || p.needsReconnect" [class.drop-folder]="folderDrag?.panel===p && folderDrag?.over==='..'"
    (dragover)="folderOver(p,'..',$event); true" (dragleave)="folderDrag && (folderDrag.over=undefined)" (drop)="dropFolder(p,'..',$event)"><td [attr.colspan]="layouts[i].visible.length"><button title="{{t('upOneLevel')}}" [disabled]="navigationLocked || p.busy || p.directory==='/'" (click)="navigate(p,'..')">↰ ..</button></td></tr>
  <tr data-file *ngFor="let f of p.files;trackBy: fileName"
      [draggable]="f.isDirectory && !f.isSymlink && !locked && !!p.sftp"
      (dragstart)="startFolderDrag(p,f,$event)" (dragend)="folderDrag=undefined"
      (dragover)="f.isDirectory && !f.isSymlink && folderOver(p,f.name,$event); true"
      (dragleave)="folderDrag && (folderDrag.over=undefined)"
      (drop)="f.isDirectory && !f.isSymlink && dropFolder(p,f.name,$event)"
      [class.drop-folder]="folderDrag?.panel===p && folderDrag?.over===f.name" [class.on]="p.marked.has(f.name)" (mousedown)="$any($event.currentTarget).closest('.scroll').focus();pick(p,f,$event)" (mouseenter)="drag(p,f,$event)"
      (dblclick)="openItem(p,f)" (contextmenu)="$event.stopPropagation();showMenu(p,f,$event)">
   <td [title]="f.name"><div class="file-label">
    <ng-container *ngIf="compare && panels[i]===p && panels[1-i].sftp && p.sftp">
     <span *ngIf="comparisons[i].difference(f,panels[1-i].listing) as diff" [class]="'difference '+diff"
      [title]="diff==='missing'?t('onlyHere'):t('metadataDiffers')">{{diff==='missing'?'+':'≠'}}</span>
    </ng-container>
    <span class="drag-item" [draggable]="!!p.sftp && !locked && copyable(f)" [title]="copyable(f)?t('dragToCopy'):f.name"><svg class="file-icon" viewBox="0 0 20 20" aria-hidden="true"><path *ngIf="f.isSymlink" stroke-width="2" d="M8 12l4-4 M7 9l-2 2a3 3 0 004 5l3-3 M8 7l3-3a3 3 0 015 4l-2 2"/><path *ngIf="!f.isSymlink && f.isDirectory" class="folder" d="M1 4h7l2 2h9v11H1z"/><path *ngIf="!f.isSymlink && !f.isDirectory" d="M4 2h8l4 4v12H4z M12 2v5h4"/></svg></span><ng-container *ngIf="f.name | fileParts as parts"><span class="file-base">{{parts.start}}</span><span class="file-tail">{{parts.end}}</span></ng-container></div></td><td *ngIf="!layouts[i].hidden.has('modified')">{{f.modified | date:'dd.MM.yy HH:mm'}}</td>
   <td *ngIf="!layouts[i].hidden.has('size')"><button *ngIf="f.isDirectory;else fileSize" title="{{t('calculateFolderSize')}}" (mousedown)="$event.stopPropagation()"
     (dblclick)="$event.stopPropagation()" (click)="$event.stopPropagation();folderSize(p,f)">{{p.folderSizes.get(f.name) || '—'}}</button>
    <ng-template #fileSize>{{formatSize(f.size)}}</ng-template></td>
   <td *ngIf="!layouts[i].hidden.has('mode')"><button title="{{t('editPermissions')}}" [disabled]="locked || p.busy || f.isSymlink" (mousedown)="$event.stopPropagation()"
    (dblclick)="$event.stopPropagation()" (click)="$event.stopPropagation();editPermissions(p,f)">{{permissions(f)}}</button></td><td *ngIf="!layouts[i].hidden.has('owner')" [title]="f.owner ?? ''">{{f.owner ?? '—'}}</td>
  </tr></tbody>
 </table></div>
 <div class="ssh-login" [class.console-open]="p.consoleOpen && p.sftp" [style.height.px]="p.consoleOpen && p.sftp ? p.consoleHeight : null"
  [attr.data-panel]="p.id" [hidden]="!p.consoleOpen && (!p.terminal || !!p.sftp)">
  <div *ngIf="p.consoleOpen && p.sftp" class="console-grip" (pointerdown)="resizeConsole(p,$event)"></div>
  <div class="terminal-frame" (focusin)="consoleFocus(p,true)" (focusout)="consoleFocus(p,false)" [attr.data-panel]="p.id"><ng-container #terminalHost></ng-container></div>
 </div></div>
 <footer *ngIf="p.sftp"><span *ngIf="p.prefix">{{t('search')}}: {{p.prefix}} · </span>{{t('files')}} {{p.fileCount}} · {{t('folders')}} {{p.files.length-p.fileCount}}
  <span *ngIf="p.marked.size"> · {{t('selected')}} {{p.marked.size}}</span>
  <button title="{{t('calculateSelectionOrFolderSize')}}" (click)="measure(p)">{{p.weight || ('Σ ' + t('size'))}}</button>
  <button class="console-toggle" [title]="t('console')" [attr.aria-label]="t('console')" [attr.aria-expanded]="p.consoleOpen" (click)="toggleConsole(p)"><i class="fas fa-terminal"></i></button>
 </footer>
 <small [class.bridge-error]="p.status && p.status===p.errorStatus" [attr.role]="p.status && p.status===p.errorStatus?'alert':'status'">{{p.status}}</small>
</div></section>
<div class="pane-divider" role="separator" aria-orientation="vertical" tabindex="0"
 [attr.aria-label]="t('paneWidth')" [title]="t('paneWidth')" aria-valuemin="15" aria-valuemax="85" [attr.aria-valuenow]="paneSplit"
 (pointerdown)="resizePanes($event)" (dblclick)="paneSplit=50" (keydown.arrowleft)="stepPaneWidth(-1,$event)" (keydown.arrowright)="stepPaneWidth(1,$event)"></div></div>
<ng-container *ngIf="columnMenu as p">
 <div class="tab-menu-backdrop" (click)="columnMenu=undefined" (contextmenu)="$event.preventDefault();columnMenu=undefined"></div>
 <div #columnPopup class="context column-menu" [style.left.px]="columnX" [style.top.px]="columnY" (keydown.escape)="closeColumns(p)" (focusout)="leaveColumns($event)">
  <strong>{{t('viewOptions')}}</strong>
  <div class="view-options">
   <label [title]="t('compareHint')"><input type="checkbox" [checked]="compare" [disabled]="!bothConnected && !compare" (change)="compare=!compare">{{t('compareFolders')}}</label>
   <label [title]="t('linkHint')"><input type="checkbox" [checked]="!!linkedRoots" [disabled]="!bothConnected && !linkedRoots" (change)="toggleLink()">{{t('linkedNavigation')}}</label>
  </div>
  <strong>{{t('columns')}}</strong>
  <label *ngFor="let c of columns | slice:1"><input type="checkbox" [checked]="!layouts[activeSide].hidden.has(c.key)" (change)="toggleColumn(c.key)"> {{c.title}}</label>
  <button (click)="layouts[activeSide].reset();closeColumns(p)">{{t('resetColumns')}}</button>
 </div>
</ng-container>
<ng-container *ngIf="tabMenu as m"><div class="tab-menu-backdrop" (click)="tabMenu=undefined" (contextmenu)="$event.preventDefault();tabMenu=undefined"></div>
 <div class="context tab-menu" [style.left.px]="m.x" [style.top.px]="m.y"><button (click)="cloneConnection(m.side,m.panel)">{{t('cloneConnection')}}</button><button (click)="tabMenu=undefined;activate(m.side,m.panel);reconnect(m.panel)">{{m.panel.sftp?t('reconnect'):t('connect')}}</button></div></ng-container>
<div #contextMenu *ngIf="menu as m" class="context" [style.left.px]="m.x" [style.top.px]="m.y" (keydown.escape)="menu=null">
 <ng-container *ngIf="m.empty">
  <button (click)="newFolder(m.panel,'file')">{{t('newFile')}}</button>
  <button (click)="newFolder(m.panel)">{{t('newFolder')}}</button>
 </ng-container>
 <ng-container *ngIf="!m.empty && !m.tarOptions">
  <div *ngFor="let a of actions" class="menu-action" [class.group-start]="a.id==='path' || a.id==='archive' || a.id==='delete'" [class.danger]="a.id==='delete'">
   <button [title]="disabledReason(m.panel,a.id)" [disabled]="unavailable(m.panel,a.id)" (click)="choose(m.panel,a.id)"><span>{{a.label}}</span><kbd>{{a.keys.join(' / ')}}</kbd></button>
   <button *ngIf="a.id==='copyTar'" class="tar-options" [title]="t('tarOptions')" [attr.aria-label]="t('tarOptions')" [disabled]="unavailable(m.panel,a.id)" (click)="showTarOptions(true)">{{t('variants')}} ▸</button>
  </div>
 </ng-container>
 <ng-container *ngIf="m.tarOptions">
  <button (click)="showTarOptions(false)">‹ {{t('back')}}</button>
  <button class="tar-folder" (click)="choose(m.panel,'copyTar','folder')">{{t('tarFolderOnly')}}</button>
  <button (click)="choose(m.panel,'copyTar','archive')">{{t('tarArchiveOnly')}}</button>
  <button (click)="choose(m.panel,'copyTar','both')">{{t('tarBoth')}}</button>
 </ng-container>
</div>
<div class="shade" *ngIf="pending || rights"></div>
<div class="dialog" role="dialog" *ngIf="pending as d">
 <span>{{d.kind==='archive'?t('archiveName'):d.kind==='extract'?(d.names.length>1?t('extractSeparate',{count:d.names.length}):t('extractFolder')):d.kind==='file'?t('newFileName'):d.kind==='mkdir'?t('newFolderName'):d.kind==='rename'?t('newName'):t('deleteSelectedItems', {count: d.names.length})}}</span>
 <input #nameInput *ngIf="d.kind!=='delete' && !(d.kind==='extract' && d.names.length>1)" (keydown.escape)="pending=null" [value]="d.name" (input)="d.name=$any($event.target).value" (keydown.enter)="confirmAction()">
 <button [disabled]="d.kind!=='delete' && !d.name" (click)="confirmAction()">{{d.kind==='archive'?t('archiveItems'):d.kind==='extract'?t('extractArchive'):(d.kind==='mkdir'||d.kind==='file')?t('create'):d.kind==='rename'?t('rename'):t('delete')}}</button><button (click)="pending=null">{{t('cancel')}}</button>
</div>
<div class="dialog rights" role="dialog" [attr.aria-label]="t('accessPermissions')" *ngIf="rights?.draft as d" (keydown.escape)="!d.saving && (rights=null)">
 <strong>{{t('accessPermissions')}} · {{d.name}}</strong>
 <label>{{t('mode')}} <input [disabled]="d.saving" [value]="d.code" (input)="d.code=$any($event.target).value;d.error=''" (keydown.enter)="savePermissions()" maxlength="4" inputmode="numeric" size="5"></label>
 <small *ngIf="!d.valid">{{t('enter3Or4DigitsFrom0To7')}}</small>
 <table><thead><tr><th></th><th>{{t('read')}}</th><th>{{t('write')}}</th><th>{{t('execute')}}</th></tr></thead>
 <tbody><tr *ngFor="let group of d.groups"><th>{{group.label}}</th>
 <td *ngFor="let bit of group.bits"><input type="checkbox" [attr.aria-label]="group.label+' '+bit" [disabled]="d.saving || !d.valid" [checked]="d.checked(bit)" (change)="d.toggle(bit)"></td></tr></tbody></table>
 <small role="alert" *ngIf="d.error">{{d.error}}</small>
 <div><button [disabled]="!d.valid || d.saving" (click)="savePermissions()">{{t('save')}}</button> <button [disabled]="d.saving" (click)="rights=null">{{t('cancel')}}</button></div>
</div>
<div class="transfer-footer"><button (click)="menuOpen=!menuOpen" [attr.aria-expanded]="menuOpen">{{menuOpen?'⌄':'›'}} {{t('transfers')}}</button>
 <small class="transfer-summary" [class.bridge-error]="transferStatus && transferStatus===transferError" [attr.role]="transferStatus && transferStatus===transferError?'alert':'status'" [title]="progressLabel">{{progressLabel}}</small>
 <small *ngIf="queuedCopies.length">{{t('waitingItem')}} · {{queuedCopies.length}}</small>
 <small *ngIf="job" class="transfer-count">{{formatSize(transferredBytes)}}<ng-container *ngIf="expectedBytes"> / {{formatSize(expectedBytes)}} · {{transferredBytes / expectedBytes | percent}}</ng-container><ng-container *ngIf="!clock.paused"> · {{averageSpeed}}</ng-container></small>
 <small *ngIf="job && timeLeft as eta" class="eta">{{eta}}</small>
 <button *ngIf="job && canPause && !conflict" class="pause" (click)="togglePause()" [disabled]="job.signal.aborted">{{clock.paused?t('resume'):t('pause')}}</button>
 <button *ngIf="job" (click)="cancelTransfer()" [disabled]="job.signal.aborted">{{t('cancel')}}</button>
 <button *ngIf="retry && !job" class="retry" (click)="retry()" [disabled]="locked">{{t('retry')}}</button>
 <progress *ngIf="job && expectedBytes" class="overall" [attr.aria-label]="t('transfers')" [value]="transferredBytes" [max]="expectedBytes"></progress>
 <button (click)="settingsOpen=!settingsOpen" [attr.aria-expanded]="settingsOpen">⚙ {{t('settingsLabel')}}</button>
 <button class="clear-history" [disabled]="!canClearTransferHistory" (click)="clearTransferHistory()">{{t('clearHistory')}}</button></div>
<div class="bridge-settings" *ngIf="settingsOpen">
 <fieldset><legend>{{t('copy')}}</legend> <label>{{t('transferMethod')}} <select [attr.aria-label]="t('transferMethod')" title="{{t('transferMethodInBothDirections')}}" [value]="mode" [disabled]="locked" (change)="mode=$any($event.target).value">
 <option value="auto">{{t('auto')}}</option><option value="sftp">SFTP</option><option value="tar">tar</option></select></label>
 <label>{{t('parallelFiles')}} <select [value]="parallelLimit" [disabled]="locked" (change)="parallelLimit=+$any($event.target).value"><option *ngFor="let n of parallelLimits" [value]="n">{{n}}</option></select></label>
</fieldset>
 <fieldset><legend>{{t('fileEditing')}}</legend> <div class="upload-setting"><span>{{t('editorLabel')}}</span><button (click)="chooseEditor()" [title]="editorApplication || t('pickEditor')">{{editorApplication ? editorApplication.split('/').pop()?.slice(0,-4) : t('auto')}} ▾</button><button *ngIf="editorApplication" (click)="resetEditor()">{{t('automaticEditor')}}</button><small *ngIf="editorError" role="alert">{{editorError}}</small></div> <label class="upload-setting"><input type="checkbox" [checked]="autoUpload" (change)="setAutoUpload($any($event.target).checked)"> {{t('automaticallyUploadChangesWhenSavedInTheEditor')}}</label></fieldset>
</div>
<div class="transfers" *ngIf="menuOpen" role="region" [attr.aria-label]="t('transfers')" [style.height.px]="queueHeight">
 <div class="queue-grip" role="separator" aria-orientation="horizontal" tabindex="0" [attr.aria-label]="t('resizeQueue')"
   (keydown.arrowup)="stepQueue(10,$event)" (keydown.arrowdown)="stepQueue(-10,$event)" [title]="t('resizeQueue')" (pointerdown)="resizeQueue($event)" (dblclick)="queueHeight=178"></div>
 <div class="transfer-list">
  <small class="empty-queue" *ngIf="!rows.length && !waitingNames.length && !queuedCopies.length && !previousBatches.length">{{job?transferStatus:t('noTransfers')}}</small>
  <ng-template #transferItems let-items>
   <div class="transfer-row" *ngFor="let row of items" [title]="row.route" [class.failed]="row.state===t('error')">
    <i [class]="row.state===t('done') ? 'fas fa-check-circle' : row.state===t('error') ? 'fas fa-exclamation-circle' : 'far fa-file'"></i>
    <span [title]="row.name+' · '+row.route">{{row.name}}</span>
    <progress [attr.aria-label]="row.name" [attr.value]="row.size ? row.bytes : null" [attr.max]="row.size || null" *ngIf="row.state===t('transferring')"></progress>
    <small><ng-container *ngIf="row.size && row.state===t('transferring')">{{row.bytes/row.size | percent}} · </ng-container>{{formatSize(row.bytes)}}<ng-container *ngIf="row.size && row.state===t('transferring')"> / {{formatSize(row.size)}}</ng-container> · {{row.state===t('transferring') && clock.paused?t('paused'):row.state}}<ng-container *ngIf="row.finished"> · {{row.finished}}</ng-container></small>
   </div>
  </ng-template>
  <div class="batch-title" *ngIf="batchTitle && !job && rows.length">{{batchTitle}}</div>
  <ng-container *ngTemplateOutlet="transferItems;context:{$implicit:rows}"></ng-container>
  <div class="transfer-row" *ngFor="let name of waitingNames"><span>{{name}}</span><small>{{job ? t('waitingItem') : t('notStartedItem')}}</small></div>
  <div class="transfer-row" *ngFor="let item of queuedCopies"><span [title]="item.label">{{item.label}}</span><small>{{t('waitingItem')}}</small></div>
  <details *ngFor="let group of previousBatches" #history (toggle)="true">
   <summary>{{group.title}} · {{group.rows.length}}</summary>
   <ng-container *ngIf="history.open"><ng-container *ngTemplateOutlet="transferItems;context:{$implicit:group.rows}"></ng-container></ng-container>
  </details>
 </div>
</div>
 <div *ngIf="conflict" class="shade"></div>
 <div #conflictDialog *ngIf="conflict as c" class="dialog conflict" role="dialog" aria-modal="true" [attr.aria-label]="t('nameConflict')" (keydown)="conflictKey($event)">
 <strong>{{t('nameAlreadyInUse')}} · {{c.existing.name}}</strong>
 <div class="compare-paths">
  <div *ngFor="let item of [c.file,c.existing];index as n">
   <b>{{n?t('destination'):t('source')}}</b>
   <span>{{n?c.destination:c.source}}</span>
   <small>{{item.isDirectory?t('folder'):formatSize(item.size)}}<ng-container *ngIf="!item.isDirectory && item.size>=1024"> ({{item.size | number}} {{t('b')}})</ng-container> · {{item.modified | date:'dd.MM.yyyy HH:mm:ss'}}</small>
  </div>
 </div>
 <small *ngIf="c.kind==='folder'">{{t('matchingFilesWillBeReplacedOtherFilesInTheFolderWillBeKept')}}</small>
 <label *ngIf="c.kind==='file'">{{t('replacePolicy')}}
  <select [value]="c.policy" (change)="c.policy=$any($event.target).value">
   <option value="replace">{{t('alwaysReplace')}}</option><option value="newer">{{t('onlyNewer')}}</option><option value="differentSize">{{t('onlyDifferentSize')}}</option>
  </select>
 </label>
 <small>{{t('keepBoth')}} → <b>{{c.alternative}}</b></small>
 <label><input type="checkbox" [checked]="c.all" (change)="c.all=!c.all"> {{t('applyToAllSimilarConflicts')}}</label>
 <div class="conflict-actions">
  <button class="primary" *ngIf="c.canReplace" (click)="chooseConflict(c.policy)">{{c.kind==='folder'?t('mergeFolders'):c.policy==='replace'?t('replace'):t('applyPolicy')}}</button>
  <button class="skip" (click)="chooseConflict('skip')">{{t('skip')}}</button>
  <button (click)="chooseConflict('rename')">{{t('keepBoth')}}</button>
  <button (click)="chooseConflict('cancel')">{{t('cancel')}}</button>
 </div></div>
 <ng-container *ngIf="editPrompt as doc">
 <div class="edit-prompt" role="dialog">
  <span>{{t('uploadChangesTo', {target: doc.target})}}</span>
  <button [disabled]="locked || doc.busy" (click)="uploadEdit(doc)">{{doc.busy?t('uploading'):t('upload')}}</button>
  <button [disabled]="doc.busy" (click)="doc.acknowledged=doc.current;doc.error=''">{{t('skip')}}</button>
  <small role="status">{{doc.error}}</small>
 </div>
</ng-container>`;
exports.styles = `
.scroll tr.drop-folder {outline:1px solid var(--mint);outline-offset:-1px;background:#285345}
.transfer-footer,.transfer-row{display:flex;align-items:center;gap:.6em}.transfer-row span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.transfer-row progress{flex:1}.ssh-login{position:absolute;inset:0;z-index:4;background:var(--theme-bg,#292c32)}.ssh-login:not([hidden]){display:flex;flex-direction:column;min-height:0}
.terminal-frame{position:relative;flex:1;min-height:0;overflow:hidden}

:host{display:flex;flex-direction:column;height:100%;min-height:0;padding:6px;position:relative}
.panels{display:grid;position:relative;grid-template-columns:var(--split,50%) minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:8px;flex:1;min-height:0}
section{display:flex;flex-direction:column;min-width:0;min-height:0;gap:3px}
.bar,footer,.dialog{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
button,select,input{font:inherit;color:inherit;background:var(--theme-bg,#282b30);border:1px solid #80808066;border-radius:3px;padding:2px 5px}
.bar svg{width:1em;height:1em;vertical-align:-.1em;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}button:disabled{opacity:.45}.connection{max-width:min(55%,16em);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bar select{max-width:min(55%,16em)}.path{position:relative}.path input{width:100%}
.popup,.context,.dialog{z-index:12;background:var(--theme-bg,#292c32);border:1px solid #777;border-radius:4px;box-shadow:0 4px 12px #0005;padding:3px}
.popup{position:absolute;top:100%;width:100%;max-height:12em;overflow:auto}.popup button,.context button{display:block;width:100%;text-align:left}
.context{position:fixed;width:min(240px,100%)}.context button{display:flex;align-items:center;justify-content:space-between;gap:.8em}.context kbd{font:inherit;font-size:.85em;color:inherit;background:transparent;white-space:nowrap}.dialog{position:absolute;top:35%;align-self:center}
.menu-action{display:flex}.context .tar-options{width:32px;flex:none;justify-content:center;border-left:1px solid #ffffff25;color:var(--mint)}
.segmented input:not(:focus){color:transparent}
.name-filter{background:#202226;color:inherit;border:0;border-bottom:1px solid #393c40;padding:3px 8px;min-width:0}.path nav{position:absolute;inset:1px auto 1px 3px;max-width:calc(100% - 3.8em);display:flex;align-items:center;overflow-x:auto;scrollbar-width:none}
.path input{padding-right:3.6em!important}.frequent-paths{position:absolute;right:2px;top:1px;bottom:1px;width:1.6em;display:grid;place-items:center;margin:0}.frequent-paths select{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.frequent-paths:focus-within{outline:1px solid var(--mint)}.path input:focus+nav{display:none}
.path nav{direction:rtl}.path nav .crumbs{display:flex;direction:ltr;flex:none;min-width:100%}.path nav button{border:0;background:transparent;padding:0;white-space:nowrap}.path nav button:hover{text-decoration:underline}
.file-area{display:flex;flex-direction:column;position:relative;flex:1;min-height:0}
.loading{position:absolute;z-index:3;top:0;left:0;right:0;padding:.4em .6em;background:var(--theme-bg,#292c32);border-bottom:1px solid #888;overflow-wrap:anywhere}
.loading span{display:inline-block;width:1em;height:1em;vertical-align:-.15em;border:2px solid #888;border-top-color:currentColor;border-radius:50%;animation:turn .8s linear infinite}
@keyframes turn{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.loading span{animation:none}}
.scroll:focus-visible{outline:2px solid var(--theme-accent,#598fcb);outline-offset:-2px}.scroll{overflow:auto;overscroll-behavior:contain;flex:1;min-height:0;border:1px solid #80808044}table{width:100%;font-size:.9em;border-collapse:collapse;user-select:none}
thead{position:sticky;top:0;background:var(--theme-bg,#292c32)}th button{width:100%;text-align:left}td{padding:2px 4px;white-space:nowrap}td:first-child{max-width:17em;overflow:hidden;text-overflow:ellipsis}
.rights{align-items:stretch;flex-direction:column;max-width:95%;padding:.7em}.rights td{text-align:center}.viewer{top:10%;max-width:90%;max-height:80%;overflow:auto}.viewer pre{flex-basis:100%;white-space:pre-wrap}.on{background:#376294;color:white}footer,small{font-size:.85em}small:empty{display:none}

:host{--surface:#1b1d20;--line:#373a3e;--mint:#85dfbd;background:#17191c;color:#e6e8eb;color-scheme:dark;font:13px -apple-system,BlinkMacSystemFont,sans-serif;padding:0}
.pane-divider{position:absolute;top:0;bottom:0;left:var(--split,50%);width:9px;transform:translateX(-50%);cursor:col-resize;touch-action:none;user-select:none;z-index:5}
.pane-divider:hover::after,.pane-divider:focus-visible::after{content:'';position:absolute;inset:0 3px;background:var(--mint)}
.panels{gap:1px;background:var(--line)}section,.session{background:#17191c;gap:0}.session{display:flex;flex-direction:column;flex:1;min-height:0}.session[hidden]{display:none}
.tabs,.bar,footer,.transfer-footer{padding:5px 9px;gap:4px;background:var(--surface)}.tabs{display:flex;align-items:center;overflow-x:auto;min-height:36px;border-bottom:1px solid var(--line)}
button,select{background:transparent;border:0;border-radius:5px;padding:4px 7px;font:inherit;color:inherit}button:hover:enabled,select:hover{background:#ffffff12}button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid var(--mint);outline-offset:-2px}
.tabs button{white-space:nowrap;color:#a7adb5}.tabs .current{background:#2a302f;color:#effcf6;box-shadow:inset 0 -2px var(--mint)}.tabs b{display:inline-block;width:6px;height:6px;background:#828890;border-radius:50%;margin-right:6px}.tabs b.online{background:var(--mint)}sup{color:#a1b3aa}
.path{background:var(--surface);padding:0 10px 6px}.path input,.dialog input:not([type=checkbox]){box-sizing:border-box;background:#222529;border:1px solid var(--line);border-radius:6px;padding:5px 8px}.path nav{inset:1px auto 7px 17px}.path nav button:last-child{color:var(--mint)}.popup{left:10px;width:calc(100% - 20px)}
.scroll{border:0;scrollbar-gutter:stable}.scroll::-webkit-scrollbar{width:9px;height:9px}.scroll::-webkit-scrollbar-thumb{background:#62696d;border:2px solid #17191c;border-radius:8px}.scroll:focus-visible{outline:1px solid #85dfbd55}thead{background:#202226;color:#afb4bb}th{font-weight:500}td{font-variant-numeric:tabular-nums;color:#b9bdc4;padding:3px 6px}td:first-child{color:#edf0f2}.on td,.on td:first-child{color:#f0fff8}.on{background:#285346}.file-icon{width:15px;height:15px;vertical-align:-3px;margin-right:7px;fill:none;stroke:#98a0a9}.file-icon .folder{fill:#89cbb1;stroke:none}
footer,.transfer-footer{color:#b7bcc3;border-top:1px solid var(--line)}.session>small:not(:empty){padding:4px 10px}
.popup,.context,.dialog,.transfers{background:#25282d;border:1px solid #45494f;border-radius:9px;padding:5px;box-shadow:0 8px 24px #0005}.context button,.popup button{padding:5px 9px}.context kbd{color:#a9b0b8}.shade{position:absolute;inset:0;background:#080a0c80;z-index:11}.dialog{max-width:94%;box-sizing:border-box;padding:16px;gap:10px}.dialog>span,.dialog>strong{flex-basis:100%}.dialog button,.transfers button{background:#373c41}.dialog button:first-of-type{background:#33584a}.conflict{align-items:flex-start;flex-direction:column;overflow-wrap:anywhere}.rights input,.transfers input,progress{accent-color:var(--mint)}
.transfers{border-radius:0;box-shadow:none}.transfer-row{min-height:27px;border-bottom:1px solid var(--line)}.transfer-row small{margin-left:auto}.transfer-row progress{height:5px}.transfer-footer{min-height:31px}
.active-side .tabs{background:#232825}
.scroll table{table-layout:fixed}.scroll td{overflow:hidden;text-overflow:ellipsis}.scroll tr.on{background:#285346}.scroll tr.on td{color:#edfff8}
.context,.popup{max-height:70vh;overflow:auto}.edit-prompt{background:#292e30;border:1px solid #55655e;border-radius:7px;padding:10px;overflow-wrap:anywhere}.edit-prompt button{background:#39433f;margin-left:5px}
.clear-history{margin-left:auto}.upload-setting{display:flex;align-items:center;gap:6px;margin:3px 0;color:#c4cbc7}.transfer-row i{color:var(--mint);margin-right:8px}.transfer-footer .transfer-summary{flex:1}.transfer-footer label{margin:0;white-space:nowrap}.bar button,.tabs button{flex-shrink:0}
.session>.bar{flex-wrap:nowrap;gap:2px;padding:6px}.session>.bar .path{order:-1;flex:1;min-width:0;padding:0}.session>.bar button.back{order:-2}.path nav{inset:1px auto 1px 5px}.path nav button{padding:2px}.session>.bar>button{padding:3px 5px}.transfer-row{padding:4px 5px}.scroll tr td{padding-top:5px;padding-bottom:5px}
.transfer-summary{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.transfer-count{white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--mint)}
.connection-tab{display:flex;align-items:center;flex:none;border-radius:5px}.tabs .connection-tab.current,.active-side .tabs .connection-tab.current{box-shadow:inset 0 -2px var(--tab-color,var(--mint))}.connection-tab b.online{background:var(--tab-color,var(--mint))}.tabs .tab-close{padding:2px 5px;color:#aab0b5}.toolbar-divider{height:16px;border-left:1px solid var(--line);margin-right:auto}.console-toggle{margin-left:auto}.ssh-login.console-open{position:relative;inset:auto;flex:none;max-height:80%;box-sizing:border-box;padding-top:6px;overflow:hidden}.console-grip{position:absolute;z-index:8;inset:0 0 auto;height:6px;background:var(--line);cursor:ns-resize;touch-action:none}.console-grip:hover{background:var(--mint)}.tab-menu-backdrop{position:fixed;inset:0;z-index:11}.tab-menu{width:190px}

.bridge-settings{display:flex;flex-wrap:wrap;gap:12px;padding:8px 12px;background:var(--surface);max-height:30%;overflow:auto}
.bridge-settings fieldset{margin:0;min-width:0;border:1px solid var(--line);border-radius:5px;padding:4px 10px 8px;display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center}
.bridge-settings legend{float:none;width:auto;font-size:inherit;color:var(--mint);padding:0 4px;margin:0}
.bridge-settings label{margin:0}.bridge-settings button,.bridge-settings select{background:#32363b}
.session>small.bridge-error,.transfer-summary.bridge-error{display:block;color:#ffcec8;background:#442724;border-left:3px solid #ff857a;padding:6px 10px;font-size:inherit;white-space:normal;overflow-wrap:anywhere}

.tabs{gap:6px;padding:4px 8px;scrollbar-width:none;flex:none}
.connection-tab{background:#24272b;border:1px solid #41464a;border-radius:6px;padding:0 3px 0 0;gap:1px}
.tabs .connection-tab.current{background:#303735;border-color:#53605b}
.tabs .connection-tab:hover,.tabs .connection-tab:focus-within{background:#33383c;border-color:#696f74}
.tabs .tab-select{display:flex;align-items:center;padding:4px 3px 4px 8px;min-height:25px;color:#c1c6cd}
.tabs .tab-select span{max-width:16em;overflow:hidden;text-overflow:ellipsis}
.tabs .current .tab-select{color:#fff}.tab-select sup{margin-left:4px}.tabs .tab-select:hover:enabled{background:none}
.tabs .tab-close{width:20px;height:20px;display:grid;place-items:center;padding:0;border-radius:4px;color:#b1b8bf}
.tab-close svg,.column-button svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:1.6;stroke-linecap:round}
.tabs .tab-close:hover:enabled,.tabs .tab-close:focus-visible{color:#ffe1dc;background:#853e3c}
.connection-tab:has(.tab-close:hover:enabled){border-color:#b56e66}
.session>.bar .forward{order:-2}.bar svg{width:16px;height:16px}
.filter-bar{display:flex;background:#202226;border-bottom:1px solid #393c40}
.filter-bar input{flex:1;border:0}.column-button{display:grid;place-items:center;color:#aab1b9;padding:2px 9px}
.column-menu{width:236px}.column-menu strong,.column-menu label{display:flex;align-items:center;gap:7px;margin:0;padding:5px 9px}
.column-menu input,.conflict input{accent-color:var(--mint)}.column-menu label:hover{background:#ffffff12}.column-menu button{border-top:1px solid var(--line);color:var(--mint)}
.scroll thead{z-index:1}.scroll th{position:relative;white-space:nowrap}.scroll th button{overflow:hidden;text-overflow:ellipsis}
.col-grip{position:absolute;left:-4px;top:0;bottom:0;width:9px;cursor:col-resize;touch-action:none;z-index:1}
.col-grip::after{content:'';position:absolute;inset:5px 4px;background:#41454a}
.col-grip:focus-visible::after,.col-grip:hover::after{inset:0 3px;background:var(--mint)}
.file-label{display:flex;align-items:center;min-width:0}.file-label svg,.file-tail{flex:none}.file-base{overflow:hidden;text-overflow:ellipsis}
.file-tail{max-width:100%;overflow:hidden;text-overflow:ellipsis}
.context:not(.tab-menu,.column-menu){width:min(282px,98vw)}.context .tar-options{width:auto;white-space:nowrap;font-size:12px}
.menu-action.group-start{border-top:1px solid #44494d;padding-top:4px;margin-top:4px}.menu-action.danger button{color:#ffaaa1}
.dialog.conflict{top:50%;transform:translateY(-50%);width:540px;max-height:92%;overflow:auto;flex-wrap:nowrap;align-items:stretch;gap:12px;z-index:15}
.conflict>strong{flex-basis:auto;font-size:15px}.compare-paths{display:grid;gap:1px;background:#384045;border-radius:6px;overflow:hidden;flex:none}
.compare-paths>div{display:grid;grid-template-columns:100px 1fr;gap:4px 10px;padding:10px;background:#1f2226}
.compare-paths b{grid-row:span 2;color:var(--mint);font-weight:500}.compare-paths small{grid-column:2}
.conflict small{font-size:12px;color:#c2c8ce}.conflict label,.conflict-actions{display:flex;align-items:center;gap:8px;margin:0;flex-wrap:wrap}
.conflict select{background:#383d42}.conflict-actions{padding-top:12px;border-top:1px solid #44494d}
.conflict-actions button{padding:7px 10px}.conflict-actions button:last-child{margin-left:auto}
.conflict-actions button:not(.primary){background:#373c41}.conflict-actions button:hover{background:#4b575c}
.conflict-actions .primary:hover{background:#437961}.conflict-actions .skip:focus{outline:2px solid var(--mint);outline-offset:1px}

.transfer-footer{position:relative;flex-wrap:wrap;gap:3px 8px;flex-shrink:0}
.transfer-footer button{white-space:nowrap}.transfer-footer .transfer-summary{flex:1 1 155px}
.transfer-footer .pause,.transfer-footer .retry{background:#304841;color:#aff2d5}
.transfer-footer .eta{font-variant-numeric:tabular-nums;white-space:nowrap}
.transfer-footer .overall{position:absolute;bottom:0;left:0;width:100%;height:3px}
.transfers{padding:0;max-height:55%;min-height:55px;display:flex;flex-direction:column;background:#1f2226;border:0}
.queue-grip{flex:none;height:7px;cursor:ns-resize;touch-action:none;background:linear-gradient(var(--line),var(--line)) center/100% 1px no-repeat}
.queue-grip::after{content:'';display:block;width:40px;height:3px;margin:2px auto;border-radius:4px;background:#68717a}
.queue-grip:hover::after{background:var(--mint)}
.transfer-list{overflow:auto;padding:0 12px;overscroll-behavior:contain}
.transfer-list summary,.batch-title,.empty-queue{display:block;padding:7px 5px;color:#abb3bc;font-size:12px}
.transfer-list summary{display:list-item;cursor:pointer;border-bottom:1px solid var(--line)}
.transfer-list summary:hover{color:#fff}.transfer-row{height:34px;gap:9px}
.transfer-row span{width:auto;min-width:0;flex:1}.transfer-row i{width:14px;text-align:center;margin:0}
.transfer-row small{color:#c0c6ce;white-space:nowrap;font-variant-numeric:tabular-nums}
.transfer-row.failed i,.transfer-row.failed small{color:#ffaaa1}
.transfer-row progress{height:8px;flex:1;min-width:25px;border:0}
progress[value]{appearance:none}progress[value]::-webkit-progress-bar{background:#3a4246;border-radius:4px}progress[value]::-webkit-progress-value{background:var(--mint);border-radius:4px}

.path .pin-path{position:absolute;right:23px;top:50%;transform:translateY(-50%);padding:0 2px;color:#aab1b9;font-size:15px}
.path .pin-path.pinned{color:#f2c37b}.filter-bar .view-mode{font-size:11px;color:var(--mint);padding:1px 5px}
.view-options{border-bottom:1px solid var(--line);margin-bottom:3px;padding-bottom:4px}
.difference{flex:none;font-weight:bold;margin-right:4px;color:#efbe76}.difference.missing{color:var(--mint)}
.drag-item{flex:none}.drag-item[draggable=true]{cursor:grab}.scroll.copy-to{outline:2px solid var(--mint);outline-offset:-2px;background:#1f302c}

section{container-type:inline-size}
.bar .connection i{display:none}.queue-grip:focus-visible::after{background:var(--mint)}
@container (max-width:435px){
 .session>.bar{flex-wrap:wrap}
 .session>.bar .path{flex:1 0 calc(100% - 58px)}
 .session>.bar .connection{max-width:none}
 .bar .toolbar-divider{margin-right:auto}
}
@container (max-width:220px){
 .session>.bar>button{padding:3px}
 .bar .connection span,.session>.bar .forward,.bar .toolbar-divider{display:none}
 .bar .connection i{display:inline}
 .session>.bar .path{flex:1 0 calc(100% - 28px)}
 .session>.bar .connection{margin-right:auto}
 .bar .path .pin-path{display:none}.bar .path nav{max-width:calc(100% - 2em)}
 .bar .path input{padding-right:2em!important}
 .filter-bar{flex-wrap:wrap}.filter-bar .name-filter{flex-basis:50%}
}
`;
