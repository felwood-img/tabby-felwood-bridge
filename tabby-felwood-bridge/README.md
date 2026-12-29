# Felwood Bridge

[Русский](#русский) · [npm](https://www.npmjs.com/package/tabby-felwood-bridge) · [GitHub Releases](https://github.com/felwood-img/tabby-felwood-bridge/releases) · [Version history](#version-history) · [История версий](#история-версий)

**A two-pane SFTP file manager for Tabby on macOS.** Open a saved SSH profile on each side, select files or folders and press **F5** to copy. You can also use your Mac in either pane.

When you copy between servers, Felwood Bridge streams the data through your Mac without writing a temporary copy to its SSD. Your private keys stay on your Mac. The servers only need to be reachable from your computer.

![Comparing two release folders in Tabby. The missing files are selected for copying.](https://raw.githubusercontent.com/felwood-img/tabby-felwood-bridge/v0.4.0/screenshots/01-panels.png)

## Install in Tabby

1. Open **Settings → Plugins → Available** and search for **felwood**.
2. Click **Get** next to **felwood-bridge**. Tabby downloads the plugin from [npm](https://www.npmjs.com/package/tabby-felwood-bridge).
3. Restart Tabby and click **Felwood Bridge** in the toolbar.

For manual installation, download the plugin ZIP from [the latest release](https://github.com/felwood-img/tabby-felwood-bridge/releases/latest). Open the plugins folder from **Settings → Plugins**, extract the archive there under `node_modules/` and restart Tabby. The resulting path should be `node_modules/tabby-felwood-bridge/package.json`.

## Compare and copy folders

- Use **+** to add independent tabs on either side. You can open the same profile twice, duplicate a tab or drag it to the other pane. When you reopen the plugin, it restores tabs, paths and navigation history. Select a remote tab to connect.
- Open **Pane options** next to the name filter and choose **Compare folders**. A `+` marks items present on one side only. A `≠` marks a difference in type, file size or modification time. The comparison covers the current level and does not read file contents.
- Turn on **Linked navigation** to browse matching subfolders together. It changes directories without copying files. Star a path to save it for that profile, paste a full file path to locate a file or filter names with a pattern like `catalina.*`.
- Drag a file or folder icon to the opposite pane to copy your selection. In **Transfers → Settings**, choose **Auto**, **SFTP** or **tar**, and set the number of simultaneous file copies from 1 to 8. The default is 1.

| Action | Shortcut | macOS alternative |
| --- | --- | --- |
| Switch panes | Shift+Tab | |
| Select a tab in the focused pane | Ctrl+1 … Ctrl+9 | |
| Edit a file | F4 | Control+Option+E |
| Copy to the other pane | F5 | Control+Option+C |
| Move to the other pane | F6 | Control+Option+M |
| Create a folder | F7 | Control+Option+N |

## Track transfers and handle conflicts

Expand **Transfers** to see individual files. The summary shows the route, speed and estimated finish time when available. You can queue another copy, pause a copy or retry unfinished items from the original tabs and folders. A growing log is copied up to its size at the start of the download.

If a name is taken, compare the two paths, sizes and dates. Replace the file, skip it or keep both. You can replace only when the source is newer or the sizes differ, then apply that choice to similar conflicts in the same operation.

| Transfer queue | Name conflict |
| --- | --- |
| ![Two files complete and one in progress](https://raw.githubusercontent.com/felwood-img/tabby-felwood-bridge/v0.4.0/screenshots/02-transfer.png) | ![Replacing release.yaml only if the source is newer](https://raw.githubusercontent.com/felwood-img/tabby-felwood-bridge/v0.4.0/screenshots/03-conflict.png) |

Screenshots show fictional servers, files and transfer values.

**Folders with many small files.** Auto can stream a folder through `tar` over the active SSH connections. For a server-to-server copy with extraction, both servers need `tar` and the source needs Python 3. To keep the archive, right-click a folder and open **Copy via tar → Options**. Save the `.tar` alone or keep it alongside the extracted folder.

**Remote editing.** F4 opens a working copy under `~/Downloads/Felwood Bridge/` in your chosen editor. Saving uploads changes to the original path by default. Turn off automatic upload under **Transfers → Settings** to confirm each upload. Keep the connection tab open while editing. For shell commands, the terminal icon below the file list opens a console in the current folder.

## Build from source

Developed on Apple Silicon with Tabby 1.0.238. The build reads Tabby’s type definitions from `/Applications/Tabby.app`. With Node.js 22 and npm, run the following from the repository root. The test command builds the plugin in `tabby-felwood-bridge/` before running the tests.

```sh
npm ci
npm test
```

[Feature guide](https://github.com/felwood-img/tabby-felwood-bridge/blob/v0.4.0/FEATURES.md) · [Architecture](https://github.com/felwood-img/tabby-felwood-bridge/blob/v0.4.0/ARCHITECTURE.md) · [Interface checks](https://github.com/felwood-img/tabby-felwood-bridge/blob/v0.4.0/design-qa.md) · [Version history](#version-history)

## Русский

**Felwood Bridge — двухпанельный SFTP-менеджер для Tabby на macOS.** Откройте сохранённый SSH-профиль с каждой стороны, выделите файлы или папки и нажмите **F5**. В любой панели можно выбрать «Мой компьютер».

При копировании с сервера на сервер данные проходят через Mac без временного файла на SSD. Приватные ключи остаются на Mac. Достаточно, чтобы оба сервера были доступны с вашего компьютера.

![Сравнение двух каталогов в Tabby. Слева выбраны файлы, которых нет справа.](https://raw.githubusercontent.com/felwood-img/tabby-felwood-bridge/v0.4.0/screenshots/01-panels-ru.png)

### Установка в Tabby

1. Откройте **Настройки → Плагины → Доступные** и введите в поиске **felwood**.
2. Нажмите кнопку установки рядом с **felwood-bridge**. Tabby скачает плагин из [npm](https://www.npmjs.com/package/tabby-felwood-bridge).
3. Перезапустите Tabby и нажмите **Felwood Bridge** на панели инструментов.

Для ручной установки скачайте ZIP с плагином из [последнего релиза](https://github.com/felwood-img/tabby-felwood-bridge/releases/latest). В разделе **Настройки → Плагины** откройте папку плагинов, распакуйте архив в её подкаталог `node_modules/` и перезапустите Tabby. После распаковки проверьте, что файл лежит по пути `node_modules/tabby-felwood-bridge/package.json`.

### Сравнение и копирование папок

- Кнопка **+** открывает новую вкладку в своей панели. Можно дважды подключиться к одному серверу, создать копию вкладки или перетащить её в другую панель. При повторном открытии плагин восстанавливает вкладки, пути и историю переходов. Для подключения по SSH нажмите на нужную вкладку.
- Нажмите **Вид панелей** рядом с фильтром и выберите **Сравнить папки**. Знак `+` отмечает элементы, которые есть только с одной стороны. Знак `≠` означает, что отличаются тип, размер файла или время изменения. Сравнение охватывает текущий уровень папок без чтения содержимого файлов.
- Включите **Связать переходы**, чтобы открывать одноимённые подпапки с обеих сторон. Файлы при этом не копируются. Звёздочка сохраняет папку в избранном для текущего профиля. Вставьте в адресную строку полный путь к файлу, чтобы найти его, или задайте в фильтре маску вроде `catalina.*`.
- Чтобы скопировать выделенное, перетащите значок файла или папки в соседнюю панель. В разделе **Передачи → Настройки** выберите способ копирования **Авто**, **SFTP** или **tar** и число одновременно копируемых файлов от 1 до 8. По умолчанию файлы копируются по одному.

| Действие | Клавиши | Второй вариант для macOS |
| --- | --- | --- |
| Переключиться между панелями | Shift+Tab | |
| Выбрать вкладку в активной панели | Ctrl+1 … Ctrl+9 | |
| Открыть файл в редакторе | F4 | Control+Option+E |
| Скопировать в соседнюю панель | F5 | Control+Option+C |
| Переместить в соседнюю панель | F6 | Control+Option+M |
| Создать папку | F7 | Control+Option+N |

### Передачи и совпадения имён

Раскройте **Передачи**, чтобы увидеть прогресс по каждому файлу. В общей строке видны направление, скорость и расчётное время завершения, если его можно определить. Можно добавить ещё одно копирование в очередь, поставить копирование на паузу или повторить незавершённые операции в исходных вкладках и папках. Если лог растёт, плагин скачает его до размера на момент начала загрузки.

Если имя уже занято, сравните пути, размеры и даты. Можно заменить файл, пропустить его или сохранить оба. Для замены есть правила «только если исходный файл новее» и «только если размеры отличаются». Выбранное правило можно применить ко всем похожим конфликтам в этой операции.

| Очередь передач | Совпадение имён |
| --- | --- |
| ![Два файла уже скопированы, третий передаётся](https://raw.githubusercontent.com/felwood-img/tabby-felwood-bridge/v0.4.0/screenshots/02-transfer-ru.png) | ![Замена release.yaml только при наличии более новой версии](https://raw.githubusercontent.com/felwood-img/tabby-felwood-bridge/v0.4.0/screenshots/03-conflict-ru.png) |

На снимках показаны вымышленные серверы, файлы и показатели передачи.

**Папки с мелкими файлами.** В режиме «Авто» плагин может передать папку потоком через `tar` по открытым SSH-соединениям. Для копирования между серверами с распаковкой нужен `tar` на обоих серверах и Python 3 на источнике. Чтобы оставить архив, нажмите правой кнопкой на папку и откройте **Копировать через tar → Варианты**. Можно сохранить только `.tar` или архив вместе с распакованной папкой.

**Редактирование на сервере.** По F4 плагин открывает в выбранном редакторе рабочую копию из `~/Downloads/Felwood Bridge/`. При сохранении изменения по умолчанию отправляются обратно по исходному пути. Чтобы каждый раз подтверждать загрузку, отключите автоматическую отправку в разделе **Передачи → Настройки**. Пока редактируете файл, держите вкладку подключения открытой. Значок терминала под списком файлов открывает консоль в текущей папке.

### Сборка из исходников

Плагин разработан на Mac с Apple Silicon и Tabby 1.0.238. Для сборки нужны определения типов из `/Applications/Tabby.app`, Node.js 22 и npm. Выполните команды из корня репозитория. Перед запуском тестов плагин соберётся в папке `tabby-felwood-bridge/`.

```sh
npm ci
npm test
```

[Возможности](https://github.com/felwood-img/tabby-felwood-bridge/blob/v0.4.0/FEATURES.md#русский) · [Архитектура](https://github.com/felwood-img/tabby-felwood-bridge/blob/v0.4.0/ARCHITECTURE.md#русский) · [Проверка интерфейса](https://github.com/felwood-img/tabby-felwood-bridge/blob/v0.4.0/design-qa.md#русский) · [История версий](#история-версий)

## Version history

| Release | What changed |
| --- | --- |
| [0.4.0](https://github.com/felwood-img/tabby-felwood-bridge/releases/tag/v0.4.0) | Compare folders side by side, navigate them together and bookmark paths per profile. Drag selections across panes, pause and retry copies, keep tar archives and set replacement rules. Navigation and refresh can reconnect a closed SSH session. |
| [0.3.0](https://github.com/felwood-img/tabby-felwood-bridge/releases/tag/v0.3.0) | Resume interrupted downloads to your Mac, track speed and completion time, create and extract archives, and duplicate or move connection tabs. Folder transfers via tar reuse Tabby’s SSH sessions. |
| [0.2.0](https://github.com/felwood-img/tabby-felwood-bridge/releases/tag/v0.2.0) | Copy several files at once, download growing logs, filter names and choose an editor. The plugin remembers tabs, paths and navigation history across launches. |
| [0.1.1](https://www.npmjs.com/package/tabby-felwood-bridge/v/0.1.1) | The npm package gained a bilingual guide and screenshots. |
| [0.1.0](https://github.com/felwood-img/tabby-felwood-bridge/releases/tag/v0.1.0) | The first public version paired local folders and SSH profiles in two panes, with server-to-server streaming, remote editing and a transfer queue. |

## История версий

| Версия | Что изменилось |
| --- | --- |
| [0.4.0](https://github.com/felwood-img/tabby-felwood-bridge/releases/tag/v0.4.0) | Появились сравнение папок, связанные переходы и избранное для каждого профиля. Выделение можно перетаскивать между панелями, копирование ставить на паузу и повторять. Добавили сохранение tar-архива, правила замены и переподключение при переходе или обновлении папки. |
| [0.3.0](https://github.com/felwood-img/tabby-felwood-bridge/releases/tag/v0.3.0) | Появились докачка файлов на Mac, скорость и время завершения передачи, создание и распаковка архивов. Вкладки можно дублировать и переносить между панелями. Копирование папок через tar использует открытые SSH-сессии Tabby. |
| [0.2.0](https://github.com/felwood-img/tabby-felwood-bridge/releases/tag/v0.2.0) | Добавили параллельное копирование файлов, скачивание растущих логов, фильтр по имени и выбор редактора. Плагин научился восстанавливать вкладки, пути и историю переходов. |
| [0.1.1](https://www.npmjs.com/package/tabby-felwood-bridge/v/0.1.1) | В пакете npm появились описание на двух языках и скриншоты. |
| [0.1.0](https://github.com/felwood-img/tabby-felwood-bridge/releases/tag/v0.1.0) | Первая публичная версия объединила локальные папки и SSH-профили в двух панелях. Уже работали передача между серверами через Mac, редактирование удалённых файлов и очередь передач. |
