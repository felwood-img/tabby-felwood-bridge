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
| Keyboard navigation | Type a name prefix and press Tab to cycle through matches. Up and Down move the selection and clear the search text. Enter opens an item and Escape clears the search. Shift+Tab moves focus between the two file lists. |
| Permissions and owner | Click a mode to edit its octal value (for example, 0640) or its read, write and execute checkboxes. Save applies it to one item. Cancel dismisses the dialog. Permission failures appear in the pane. Owner shows the local or remote username when available, otherwise the UID. |
| Refresh | A loading indicator shows the destination path while a directory loads. Revisiting can use that pane’s cache for up to ten seconds. Refresh reads through the existing connection and preserves the selection of items still present. |
| Select | Click for one item, Shift for a range, Ctrl or ⌘ for individual items. Drag across adjacent rows to select them. |
| Calculate size | The footer counts files and folders. Click the dash in a folder’s Size cell to measure that folder. Σ calculates the selection or the whole directory tree in the background. Navigating away clears the result. |
| Transfer | Copy files and folders between the visible panes. A single Auto, SFTP or streaming tar setting applies in both directions. |
| Copy via tar | Right-click a folder. Click **Copy via tar** to extract directly, or use **Options ▸** to save an uncompressed `.tar` at the destination, with or without the extracted folder. Each selected folder gets its own archive. |
| Transfers menu | The queue starts collapsed. Expand it to see the selected files with progress and status, or one row for a tar archive. The collapsed row shows total bytes, percentage when the size is known, and the local completion time after a successful copy or save. Cancellation works while collapsed. Completed files stay at the destination. Automatic upload of editor saves is enabled by default. Turn it off to confirm each upload. This preference persists across launches. |
| Conflicts | Skip, keep both names, or replace a regular file. Compare both paths, dates and file sizes. You can replace only newer files or only files whose sizes differ. **Merge folders** replaces matching files and keeps unrelated files. Apply to all handles files, folder merges and saved tar archives separately. |
| Copy path | Use the context menu or ⌥⌘C. Multiple paths appear one per line in display order. |
| File actions | Right-click or use a two-finger secondary click. Copy and Move target the opposite pane. Download saves to ~/Downloads. Rename acts on a single item. Delete asks for confirmation and uses rm on the selected side. |

Use **Pane options** next to the name filter or right-click a column header to hide columns. Drag the divider to the left of a column or focus it and press the arrow keys to resize. Each pane remembers its own layout. Long names keep the beginning and the ending visible.

**Compare folders** checks the current level of the two listings. A + marks an item found on one side only. A ≠ marks a difference in type, file size or modification time. Content is not read. **Linked navigation** follows matching subfolders and stops when you switch tabs, leave the starting tree or encounter a missing folder. Both options start off. Use the star in the path bar for per-profile favorites and the arrows to go back and forward.

Drag a file or folder icon into the other pane to copy the selection to its current folder. Hover over the × to see which connection it will close.

Drag the top edge of the expanded queue to resize it. The summary shows the route, count, speed and estimated finish time when the total size is known. Hover over a row for full paths. You can pause a copy between blocks or retry unfinished items in the original tabs and folders. A partially copied directory may prompt for a merge on retry. Older operations appear as collapsed groups, up to ten per window.

Clear history in Transfers removes finished entries. During a transfer, active and waiting items stay visible.

Open Settings in the transfer bar to find the copy method and a parallel file limit (1–8, default 1). Copy and Download can process selected files concurrently. Folders and moves are processed sequentially.

Click the editor name under Settings → File editing to choose a macOS application for local and remote files. The choice persists across restarts. Auto restores the default editor selection.

The arrow at the right of the path field lists the 12 most frequently visited folders for that profile. Recent visits break ties.

Opening a remote log shows download progress in Transfers and supports cancellation. Appends during the download are left for the next copy.

Right-click selected files and folders to create a tar.gz archive in the current pane. Select one or more tar, compressed tar, ZIP or gzip files to extract each into a separate new folder. The tar extractor supports relative symbolic links that stay inside the extracted folder. Both actions require Python 3 on the selected host.

Right-click a connection tab to duplicate it in the same folder with an independent session. Drag a tab onto the opposite tab bar to move its existing connection.

Drag the divider to resize the panes. Double-click it to restore equal widths.

In either pane, filter names with a substring or a wildcard such as `catalina.*`. Click a path segment to return keyboard focus to the list. Arrow keys or Escape clear the type-ahead search. Open a symbolic link to enter its directory or edit its target. Remote link editing requires GNU realpath.

On macOS, hold **Control+Option** and press **R** to rename, **E** to edit, **C** to copy, **D** to download, **M** to move, **N** to create a folder or **Backspace** to request deletion.

In the file list, **F2** or **Shift+F6** renames, **F4** edits, **F5** copies, **Shift+F5** downloads, **F6** moves, **F7** creates a folder and **F8** asks to delete. Editing a remote file creates a working copy under `~/Downloads/Felwood Bridge/edit-…`. In confirmation mode, choose Upload or Skip after saving. Upload uses the original profile and path even after navigation. A SHA-256 check detects changes to the remote original. Monitoring lasts while the tab is open. Uploading an edit requires the original SSH connection and GNU cp, sha256sum and mv on the server.

### Interface language and restart

The plugin uses the first preferred macOS language at startup. Russian selects Russian and unsupported languages fall back to English. To add a language, copy `src/locales/en.json` to a file named for the language code, translate its values, preserve keys and placeholders such as `{target}`, register the dictionary in `src/language.ts`, and run `npm run build`. Regional variants share a dictionary and missing strings fall back to English.

When reopened from the toolbar, Felwood Bridge restores the last closed layout, including up to 100 back-navigation entries per tab. When Tabby restores tabs on restart, Felwood Bridge restores the tab order, selected tabs and last directories in both panes. Local directories open immediately. Select a remote tab to reconnect.

On the same Mac volume, F6 uses a single rename when possible. For a transfer by copying, Felwood Bridge verifies files before removing each original. Cancel stops further removals and leaves completed copies in place.

To resume a failed SSH download, retry in the same window and destination folder. Python 3 checks the partial file and reads the remaining bytes from one open file. If the prefix differs or Python 3 is unavailable, the download restarts. A failed final SHA-256 check leaves the previous destination file intact.

## Русский

| Действие | Управление |
|---|---|
| Выбрать сторону | В каждой панели первым идёт «Мой компьютер», затем недавние подключения и полный список SSH-профилей с их группами, значками и цветами. Штатное меню Tabby поддерживает поиск и выбор с клавиатуры. Переподключение доступно по правому щелчку на вкладке. Крестик рядом с именем закрывает вкладку. Подчёркивание использует цвет профиля. Перетаскивание вкладки в своём ряду меняет её позицию и номер горячей клавиши. Кнопка ＋ над каждой панелью добавляет вкладку с отдельным подключением и каталогом. Fn+1…9 переключает вкладки панели в фокусе, если клавиатура передаёт Fn в Tabby. Также доступно Ctrl+1…9. Очередь передач по умолчанию свёрнута. SSH-подключение открывается внутри панели Felwood Bridge. При выборе профиля или нажатии ＋ новая сессия пробует открыть текущий каталог видимой вкладки противоположной стороны. Если путь недоступен, SSH-панель открывает /, затем пробует домашний каталог (~). «Мой компьютер» в этом случае открывает домашнюю папку Mac. |
| Консоль | Кнопка терминала справа от счётчика файлов открывает консоль над нижней строкой. У каждой вкладки своя консоль. Для SSH используется действующий сеанс, для Mac открывается локальная оболочка. Потяните верхнюю границу, чтобы изменить высоту. |
| Перейти | Enter открывает путь. Tab дополняет имя каталога. Варианты появляются поверх списка и закрываются при потере фокуса. Tab перебирает варианты, Enter принимает вариант, Esc закрывает список. |
| Навигация | В одной строке пути щелчок по сегменту открывает папку, щелчок по свободному месту или фокус с клавиатуры включает ввод. Backspace в списке или строка ↰ .. поднимают на уровень. ← возвращает в предыдущий каталог, ⌂ открывает корень /. Двойной щелчок открывает папку или файл в Sublime Text (при отсутствии — TextEdit). |
| Список | После строки .. идут папки, затем файлы. Щелчок по имени, дате изменения, правам, владельцу или размеру сортирует каждую группу. Повторный щелчок меняет направление. Права показаны в восьмеричном виде. |
| Новый файл | Кнопка «Новый файл» создаёт пустой файл в текущем каталоге. Существующее имя отклоняется. |
| Клавиатура списка | Набор букв ищет по началу имени, Tab перебирает совпадения. Shift+Tab переводит фокус в список файлов соседней панели, повторное нажатие возвращает обратно. ↑ и ↓ перемещают выделение, сбрасывая текст поиска. Enter открывает объект, Esc сбрасывает поиск. |
| Права и владелец | Щелчок по правам открывает код (например, 0640) и галочки чтения, записи и выполнения. «Сохранить» применяет права к одному объекту, «Отмена» закрывает диалог. При отказе показывается ошибка. Колонка «Владелец» показывает имя пользователя с соответствующего сервера или Mac. Если имя определить не удалось, остаётся UID. |
| Новая папка | Кнопка с папкой и плюсом создаёт подкаталог на выбранной стороне. Введите имя и нажмите Enter. |
| Обновить список | Пока каталог читается, над списком видны индикатор и путь назначения. При повторном переходе список берётся из кеша панели до 10 секунд. Кнопка с двумя стрелками сразу перечитывает текущий каталог через открытое соединение и сохраняет выделение существующих объектов. После обновления панель показывает время завершения. |
| Выделить | Щелчок — один объект, Shift — диапазон, Ctrl или ⌘ — отдельные объекты. Протягивание мышью выделяет смежные строки. |
| Посчитать размер | Внизу — число файлов и папок. Нажмите тире в колонке размера для подсчёта конкретной папки. Σ считает размер выделения или всего дерева в фоне. При переходе в другой каталог результат сбрасывается. |
| Передать | Копирование между панелями поддерживает файлы и каталоги. Общий переключатель под панелями задаёт режим в обе стороны: Авто, SFTP или поток tar через Mac. |
| Копировать через tar | В контекстном меню папки нажмите **Копировать через tar** для распаковки на лету. Кнопка **Варианты ▸** позволяет сохранить у получателя только архив или папку вместе с архивом. Для каждой выбранной папки создаётся отдельный `.tar` без сжатия. |
| Меню «Передачи» | Флажок автоматической загрузки изменений из редактора включён по умолчанию. Снимите его, чтобы подтверждать загрузку после сохранения. Выбор сохраняется между запусками. Нижняя панель показывает выбранные файлы с прогрессом и состоянием. Для tar отображается одна строка на весь архив. В свёрнутой строке виден общий переданный объём, а при известном размере — процент. После успешного сохранения или копирования появляется результат с местным временем до секунды. Отмена доступна и при свёрнутой панели. Меню можно свернуть. Уже скопированные объекты остаются на получателе. |
| Совпадение имён | Можно пропустить объект, сохранить оба под разными именами или заменить обычный файл. В окне видны оба пути, даты, размеры и новое имя для сохранения обоих объектов. Для отдельных файлов доступны правила замены по дате и размеру. «Объединить папки» заменяет совпадающие файлы и сохраняет остальные файлы получателя. Флажок «Применять ко всем» запоминает решения отдельно для файлов, слияния папок и сохранения архивов tar. |
| Копировать путь | Через контекстное меню или ⌥⌘C в списке файлов. При множественном выделении каждый путь помещается на отдельной строке в порядке отображения. |
| Действия | Правый щелчок или вторичный щелчок двумя пальцами открывает меню. Копировать и переместить — в другую панель. Скачать — в ~/Downloads на Mac. Переименование — для одного объекта, удаление — с подтверждением. Выбранные объекты удаляются командой rm на соответствующей стороне, без пофайлового обхода через SFTP. |

Откройте **«Вид панелей»** справа от фильтра или щёлкните правой кнопкой по заголовку таблицы, чтобы скрыть колонки. Ширину можно менять за левую границу колонки мышью или стрелками на клавиатуре. Панели запоминают настройки отдельно. В длинных именах видны начало и конец.

**«Сравнить папки»** сопоставляет два открытых списка на текущем уровне. Знак + отмечает объект, который есть только с одной стороны. Знак ≠ указывает на разный тип, размер файла или время изменения. Содержимое не читается. **«Связать переходы»** открывает одноимённые подпапки и отключается при смене вкладки, выходе из начального каталога или отсутствии второй папки. Оба режима по умолчанию выключены. Звезда в пути добавляет папку в избранное профиля. Стрелки ведут назад и вперёд по истории.

Перетащите значок файла или папки на другую панель, чтобы скопировать выделение в её текущий каталог. При наведении на крестик подсвечивается вкладка, которая закроется.

Потяните верхнюю границу раскрытой очереди, чтобы изменить высоту. Сводка показывает направление, количество объектов, скорость и прогноз времени окончания при известном объёме. Полные пути видны при наведении на строку. Копирование можно приостановить между блоками. Повтор запускает незавершённые объекты в исходных вкладках и папках. Для частично скопированной папки возможен повторный запрос на объединение. В истории окна доступно до десяти предыдущих операций в свёрнутых группах.

Кнопка «Очистить историю» в передачах убирает завершённые записи. Во время копирования текущий файл и очередь ожидания остаются видны.

В разделе «Настройки» строки «Передачи» можно выбрать способ копирования и число одновременно передаваемых файлов (1–8, по умолчанию 1). Параллельная передача работает при копировании и скачивании выбранных файлов. Папки и перемещения обрабатываются последовательно.

Нажмите на название редактора в «Настройки» → «Редактирование файлов», чтобы выбрать приложение macOS для локальных и удалённых файлов. Выбор сохраняется после перезапуска. «Авто» возвращает автоматический выбор.

Стрелка справа от пути показывает 12 самых посещаемых каталогов этого профиля. При равном числе посещений выше будет недавно открытый каталог.

При открытии удалённого лога в редакторе строка «Передачи» показывает прогресс скачивания и позволяет его отменить. Строки, дописанные во время скачивания, попадут в следующую копию.

Выберите файлы и папки и нажмите «Заархивировать» в контекстном меню. Архив tar.gz создаётся в текущем каталоге. Выберите один или несколько архивов tar, сжатый tar, ZIP или gzip и нажмите «Распаковать». Для каждого архива создаётся отдельная папка. При распаковке tar восстанавливаются относительные симлинки, которые остаются внутри папки. Для обеих операций нужен Python 3 на выбранной стороне.

Правый щелчок по вкладке → «Клонировать подключение» открывает независимую сессию в том же каталоге. Перетащите вкладку на полосу вкладок противоположной панели, чтобы перенести действующее подключение.

Перетащите разделитель, чтобы изменить ширину панелей. Двойной щелчок возвращает им одинаковую ширину.

В каждой панели можно фильтровать имена по подстроке или маске вроде `catalina.*`. Клик по сегменту пути возвращает фокус списку. Стрелки или Escape сбрасывают поиск набором. По симлинку можно открыть каталог или редактировать целевой файл. Для редактирования по ссылке на сервере нужен GNU realpath.

На macOS удерживайте **Control+Option**. **R** переименовывает, **E** открывает редактор, **C** копирует, **D** скачивает, **M** перемещает, **N** создаёт папку, **Backspace** запрашивает удаление.

В списке файлов F2 или Shift+F6 открывает переименование, F4 — редактор, F5 — копирование в соседнюю панель, Shift+F5 — скачать в ~/Downloads, F6 — перемещение, F7 — новую папку, F8 — подтверждение удаления. Для внешнего редактора удалённый файл сохраняется отдельной копией в `~/Downloads/Felwood Bridge/edit-…`; в режиме подтверждения после сохранения вкладка предлагает «Загрузить» или «Пропустить». Загрузка идёт в исходный профиль и путь, даже если панель перешла в другую папку. Изменившийся на сервере оригинал защищён проверкой SHA-256. Наблюдение действует, пока открыта вкладка. Для публикации нужны исходное SSH-соединение и GNU cp, sha256sum и mv на сервере.

### Язык интерфейса

Felwood Bridge использует первый предпочтительный язык macOS. Для русского открывается русский интерфейс, для неподдерживаемых языков — английский. Язык применяется при запуске плагина.

Чтобы добавить язык, скопируйте `src/locales/en.json` в файл с кодом языка, переведите значения, сохраняя ключи и параметры вида `{target}`. Подключите словарь в `src/language.ts` и выполните `npm run build`. Региональные варианты используют общий словарь языка, а отсутствующие ключи — английский текст.

При открытии по иконке Felwood Bridge возвращает вкладки последнего закрытого окна и до 100 переходов для кнопки «Назад» в каждой вкладке. Если в Tabby включено восстановление вкладок, после перезапуска Felwood Bridge восстанавливает порядок вкладок, выбранную вкладку и последний каталог каждой вкладки в обеих панелях. Локальные папки открываются сразу. Для подключения по SSH нажмите на нужную вкладку.

При копировании отдельных файлов можно открывать другие каталоги в панелях. Источник и назначение фиксируются при запуске. Общая строка показывает среднюю скорость, а завершённые строки — местную дату и время завершения с точностью до секунды.

После ошибки чтения при скачивании отдельного файла по SSH на Mac повторите операцию в ту же папку в том же окне Felwood Bridge. Докачка через Python 3 сверяет SHA-256 полученной части и читает остаток из того же открытого файла, даже если исходный лог переименовали. При несовпадении начала файла или отсутствии Python 3 загрузка начинается заново. Если итоговая проверка SHA-256 не прошла, прежний файл назначения сохраняется.

При перемещении на одном томе Mac F6 по возможности переименовывает объект за одну операцию. При переносе копированием плагин проверяет каждый файл перед удалением исходника. Отмена останавливает дальнейшее удаление и сохраняет готовые копии.
