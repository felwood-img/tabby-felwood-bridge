# Felwood Bridge — features

[Русский](#русский)

| Action | Controls and behavior |
| --- | --- |
| Connections and tabs | Each pane lists My Computer first, then recent connections and SSH profiles with their groups, icons and colors. Search and navigate with the keyboard in Tabby’s profile picker. Use + for a new independent tab, right-click a tab to reconnect, or click × to close. The active tab uses the profile color. Drag a tab within its row to change its position and shortcut number. Ctrl+1…9 selects a tab in the focused pane. Fn+1…9 also works if the keyboard sends Fn to Tabby. SSH opens inside the pane. New connections first try the opposite visible tab’s directory. If unavailable, SSH tries the root directory and then the remote home directory. My Computer falls back to the Mac home directory. |
| Console | Click the terminal icon beside the file count to open that tab’s console above the status bar. Remote tabs reuse their SSH session. Local tabs open a shell. Drag the top edge to resize. |
| Path entry | Enter opens the path. Tab completes directory names or cycles through suggestions. Enter accepts a suggestion. Escape or moving focus away dismisses the popup. |
| Navigation | Click a path segment to open that folder. Click empty space in the path field or focus it with the keyboard to edit. Backspace in the list or the parent row goes up one level. The back button returns to the previous directory. Home opens the root. Double-click to open a folder or edit a file in Sublime Text, falling back to TextEdit. |
| Sorting | The parent row comes first, then folders, then files. Click Name, Modified, Size, Permissions or Owner to sort within each group. Click again to reverse the order. Permissions appear in octal. |
| New file or folder | New File creates an empty file and rejects an existing name. The folder-plus button creates a subdirectory in that pane. Enter confirms the name. |
| Keyboard navigation | Type a name prefix and press Tab to cycle through matches. Up and Down move the selection and preserve the search text. Enter opens an item and Escape clears the search. Shift+Tab moves focus between the two file lists. |
| Permissions and owner | Click a mode to edit its octal value (for example, 0640) or its read, write and execute checkboxes. Save applies it to one item. Cancel dismisses the dialog. Permission failures appear in the pane. Owner shows the local or remote username when available, otherwise the UID. |
| Refresh | A loading indicator shows the destination path while a directory loads. Revisiting can use that pane’s cache for up to ten seconds. Refresh reads through the existing connection and preserves the selection of items still present. |
| Select | Click for one item, Shift for a range, Ctrl or ⌘ for individual items. Drag across adjacent rows to select them. |
| Calculate size | The footer counts files and folders. Click the dash in a folder’s Size cell to measure that folder. Σ calculates the selection or the whole directory tree in the background. Navigating away clears the result. |
| Transfer | Copy files and folders between the visible panes. A single Auto, SFTP or streaming tar setting applies in both directions. |
| Transfers menu | The queue starts collapsed. Expand it to see up to four recent files with progress and status, or one row for a tar archive. The collapsed row shows total bytes, percentage when the size is known, and the local completion time after a successful copy or save. Cancellation works while collapsed. Completed files stay at the destination. Automatic upload of editor saves is enabled by default. Turn it off to confirm each upload. This preference persists across launches. |
| Conflicts | Skip, keep both names, or replace a regular file. Replacing a folder merges it via SFTP, overwriting matching regular files and preserving other destination files. Apply to all remembers the decision for similar conflicts in this operation. |
| Copy path | Use the context menu or ⌥⌘C. Multiple paths appear one per line in display order. |
| File actions | Right-click or use a two-finger secondary click. Copy and Move target the opposite pane. Download saves to ~/Downloads. Rename acts on a single item. Delete asks for confirmation and uses rm on the selected side. |

In the file list, **F2** or **Shift+F6** renames, **F4** edits, **F5** copies, **Shift+F5** downloads, **F6** moves, **F7** creates a folder and **F8** asks to delete. Editing a remote file creates a working copy under `~/Downloads/Felwood-…`. In confirmation mode, choose Upload or Skip after saving. Upload uses the original profile and path even after navigation. A SHA-256 check detects changes to the remote original. Monitoring lasts while the tab is open. Uploading an edit requires the original SSH connection and GNU cp, sha256sum and mv on the server.

### Interface language and restart

The plugin uses the first preferred macOS language at startup. Russian selects Russian and unsupported languages fall back to English. To add a language, copy `src/locales/en.json` to a file named for the language code, translate its values, preserve keys and placeholders such as `{target}`, register the dictionary in `src/language.ts`, and run `npm run build`. Regional variants share a dictionary and missing strings fall back to English.

When Tabby restores tabs on restart, Felwood Bridge opens with two local panes. Select remote connections again as needed.

## Русский

| Действие | Управление |
|---|---|
| Выбрать сторону | В каждой панели первым идёт «Мой компьютер», затем недавние подключения и полный список SSH-профилей с их группами, значками и цветами. Штатное меню Tabby поддерживает поиск и выбор с клавиатуры. Переподключение доступно по правому щелчку на вкладке. Крестик рядом с именем закрывает вкладку. Подчёркивание использует цвет профиля. Перетаскивание вкладки в своём ряду меняет её позицию и номер горячей клавиши. Кнопка ＋ над каждой панелью добавляет вкладку с отдельным подключением и каталогом. Fn+1…9 переключает вкладки панели в фокусе, если клавиатура передаёт Fn в Tabby. Также доступно Ctrl+1…9. Очередь передач по умолчанию свёрнута. SSH-подключение открывается внутри панели Felwood Bridge. При выборе профиля или нажатии ＋ новая сессия пробует открыть текущий каталог видимой вкладки противоположной стороны. Если путь недоступен, SSH-панель открывает /, затем пробует домашний каталог (~). «Мой компьютер» в этом случае открывает домашнюю папку Mac. |
| Консоль | Кнопка терминала справа от счётчика файлов открывает консоль над нижней строкой. У каждой вкладки своя консоль. Для SSH используется действующий сеанс, для Mac открывается локальная оболочка. Потяните верхнюю границу, чтобы изменить высоту. |
| Перейти | Enter открывает путь. Tab дополняет имя каталога. Варианты появляются поверх списка и закрываются при потере фокуса. Tab перебирает варианты, Enter принимает вариант, Esc закрывает список. |
| Навигация | В одной строке пути щелчок по сегменту открывает папку, щелчок по свободному месту или фокус с клавиатуры включает ввод. Backspace в списке или строка ↰ .. поднимают на уровень. ← возвращает в предыдущий каталог, ⌂ открывает корень /. Двойной щелчок открывает папку или файл в Sublime Text (при отсутствии — TextEdit). |
| Список | После строки .. идут папки, затем файлы. Щелчок по имени, дате изменения, правам, владельцу или размеру сортирует каждую группу. Повторный щелчок меняет направление. Права показаны в восьмеричном виде. |
| Новый файл | Кнопка «Новый файл» создаёт пустой файл в текущем каталоге. Существующее имя отклоняется. |
| Клавиатура списка | Набор букв ищет по началу имени, Tab перебирает совпадения. Shift+Tab переводит фокус в список файлов соседней панели, повторное нажатие возвращает обратно. ↑ и ↓ перемещают выделение, сохраняя текст поиска. Enter открывает объект, Esc сбрасывает поиск. |
| Права и владелец | Щелчок по правам открывает код (например, 0640) и галочки чтения, записи и выполнения. «Сохранить» применяет права к одному объекту, «Отмена» закрывает диалог. При отказе показывается ошибка. Колонка «Владелец» показывает имя пользователя с соответствующего сервера или Mac. Если имя определить не удалось, остаётся UID. |
| Новая папка | Кнопка с папкой и плюсом создаёт подкаталог на выбранной стороне. Введите имя и нажмите Enter. |
| Обновить список | Пока каталог читается, над списком видны индикатор и путь назначения. При повторном переходе список берётся из кеша панели до 10 секунд. Кнопка с двумя стрелками сразу перечитывает текущий каталог через открытое соединение и сохраняет выделение существующих объектов. |
| Выделить | Щелчок — один объект, Shift — диапазон, Ctrl или ⌘ — отдельные объекты. Протягивание мышью выделяет смежные строки. |
| Посчитать размер | Внизу — число файлов и папок. Нажмите тире в колонке размера для подсчёта конкретной папки. Σ считает размер выделения или всего дерева в фоне. При переходе в другой каталог результат сбрасывается. |
| Передать | Копирование между панелями поддерживает файлы и каталоги. Общий переключатель под панелями задаёт режим в обе стороны: Авто, SFTP или поток tar через Mac. |
| Меню «Передачи» | Флажок автоматической загрузки изменений из редактора включён по умолчанию. Снимите его, чтобы подтверждать загрузку после сохранения. Выбор сохраняется между запусками. Нижняя панель показывает до четырёх последних файлов с прогрессом и состоянием. Для tar отображается одна строка на весь архив. В свёрнутой строке виден общий переданный объём, а при известном размере — процент. После успешного сохранения или копирования появляется результат с местным временем до секунды. Отмена доступна и при свёрнутой панели. Меню можно свернуть. Уже скопированные объекты остаются на получателе. |
| Совпадение имён | Можно пропустить объект, сохранить оба под разными именами или заменить обычный файл. Для двух папок «Заменить» объединяет содержимое через SFTP, заменяя одноимённые обычные файлы и сохраняя остальные файлы назначения. Флажок запоминает выбор для таких же конфликтов до конца операции. |
| Копировать путь | Через контекстное меню или ⌥⌘C в списке файлов. При множественном выделении каждый путь помещается на отдельной строке в порядке отображения. |
| Действия | Правый щелчок или вторичный щелчок двумя пальцами открывает меню. Копировать и переместить — в другую панель. Скачать — в ~/Downloads на Mac. Переименование — для одного объекта, удаление — с подтверждением. Выбранные объекты удаляются командой rm на соответствующей стороне, без пофайлового обхода через SFTP. |

В списке файлов F2 или Shift+F6 открывает переименование, F4 — редактор, F5 — копирование в соседнюю панель, Shift+F5 — скачать в ~/Downloads, F6 — перемещение, F7 — новую папку, F8 — подтверждение удаления. Для внешнего редактора удалённый файл сохраняется отдельной копией в ~/Downloads/Felwood-…; в режиме подтверждения после сохранения вкладка предлагает «Загрузить» или «Пропустить». Загрузка идёт в исходный профиль и путь, даже если панель перешла в другую папку. Изменившийся на сервере оригинал защищён проверкой SHA-256. Наблюдение действует, пока открыта вкладка. Для публикации нужны исходное SSH-соединение и GNU cp, sha256sum и mv на сервере.

### Язык интерфейса

Felwood Bridge использует первый предпочтительный язык macOS. Для русского открывается русский интерфейс, для неподдерживаемых языков — английский. Язык применяется при запуске плагина.

Чтобы добавить язык, скопируйте `src/locales/en.json` в файл с кодом языка, переведите значения, сохраняя ключи и параметры вида `{target}`. Подключите словарь в `src/language.ts` и выполните `npm run build`. Региональные варианты используют общий словарь языка, а отсутствующие ключи — английский текст.

Если в Tabby включено восстановление вкладок, после перезапуска Felwood Bridge открывается с двумя локальными панелями. Удалённые подключения можно выбрать заново.
