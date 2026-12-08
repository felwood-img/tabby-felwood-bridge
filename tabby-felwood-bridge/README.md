# Felwood Bridge

[Русский](#русский)

Felwood Bridge is a two-pane file manager for Tabby. Open an SSH profile on each side, select files or folders, and press **F5** to copy them between servers. Data streams through your Mac. Private keys stay on your computer, and the transfer requires no temporary file on its SSD.

![Two panes with demo profiles](https://raw.githubusercontent.com/felwood-img/tabby-felwood-bridge/v0.2.0/screenshots/01-panels.png)

## Install from npm in Tabby

Open **Settings → Plugins → Available**, search for **felwood**, select **felwood-bridge**, and click **Get**. Restart Tabby and click **Felwood Bridge** in the toolbar. Developed with Tabby 1.0.238 on Apple Silicon. [Package on npm](https://www.npmjs.com/package/tabby-felwood-bridge)

To download the npm archive directly, run `npm pack tabby-felwood-bridge`. For manual installation, you can also download the [release ZIP](https://github.com/felwood-img/tabby-felwood-bridge/releases/latest). Extract its `tabby-felwood-bridge` folder into the `node_modules` subdirectory of Tabby’s plugins folder (**Settings → Plugins → Plugins folder**). Create `node_modules` if needed, then restart Tabby.

## New in 0.2.0

- Copy up to eight selected files at once (default one). Follow progress, cancel a transfer, or open a growing log while the server keeps writing.
- Choose your editor in **Transfers → Settings**. Remote edits use a local working copy and can be uploaded automatically or after confirmation.
- Reopen the plugin from the toolbar to restore both panes, tabs, paths and navigation history. Remote tabs connect when selected.
- Resize the panes, filter names with `catalina.*`, complete paths with Tab, and open symbolic links. On Mac, **Control+Option+C** copies and **Control+Option+E** opens the editor.

## Using the file manager

- Choose **My Computer** or a saved SSH profile in either pane. **+** adds another independent connection on that side.
- **Shift+Tab** switches panes. **F5** copies the selection to the other pane and **F6** moves it. Expand **Transfers** for progress and cancellation.
- If a name already exists, replace the file, skip it, or keep both. You can apply your choice to similar conflicts for the rest of the operation.
- **F4** opens a remote file in your editor using a working copy in `~/Downloads/Felwood Bridge`. In **Transfers**, choose automatic upload after saving or confirmation before uploading.
- Choose **SFTP** for ordinary transfers. **tar** streams a directory through OpenSSH and requires GNU tar on both servers and matching aliases in your Mac’s SSH configuration. **Auto** chooses based on directory contents.

| Transfer progress | Name conflict |
| --- | --- |
| ![Transfer queue](https://raw.githubusercontent.com/felwood-img/tabby-felwood-bridge/v0.2.0/screenshots/02-transfer.png) | ![Name conflict](https://raw.githubusercontent.com/felwood-img/tabby-felwood-bridge/v0.2.0/screenshots/03-conflict.png) |

Screenshots use fictional profiles, files and progress values. See the [feature guide](https://github.com/felwood-img/tabby-felwood-bridge/blob/v0.2.0/FEATURES.md), [architecture notes](https://github.com/felwood-img/tabby-felwood-bridge/blob/v0.2.0/ARCHITECTURE.md) and [interface checks](https://github.com/felwood-img/tabby-felwood-bridge/blob/v0.2.0/design-qa.md).

## Build from source

Install Tabby 1.0.238 at `/Applications/Tabby.app`. The build uses the type definitions bundled with Tabby. From the repository root, with Node.js 22 and npm, run:

```sh
npm ci
npm run build
```

The built plugin is in `tabby-felwood-bridge/`.

## Русский

Felwood Bridge — двухпанельный файловый менеджер для Tabby. Откройте SSH-профиль слева, другой профиль справа и нажмите **F5**, чтобы скопировать выделенные файлы или папки между серверами. Данные проходят через Mac потоком. Приватные ключи остаются на компьютере, промежуточный файл для такого копирования не создаётся.

### Новое в 0.2.0

- Копируйте до восьми выбранных файлов одновременно. По умолчанию передаётся один файл. В очереди виден прогресс, передачу можно отменить, а растущий лог можно скачать для просмотра.
- В разделе **Передачи → Настройки** выберите редактор и режим обратной загрузки изменений.
- При открытии по иконке восстанавливаются вкладки обеих панелей, пути и история переходов. SSH подключается при выборе вкладки.
- Ширину панелей можно менять. Доступны фильтр по маске `catalina.*`, дополнение пути по Tab и открытие симлинков. На Mac **Control+Option+C** копирует, **Control+Option+E** открывает редактор.

![Две панели с демонстрационными профилями](https://raw.githubusercontent.com/felwood-img/tabby-felwood-bridge/v0.2.0/screenshots/01-panels.png)

## Установка через Tabby или из ZIP

Проверено на macOS с Apple Silicon в Tabby 1.0.238. Откройте **Настройки → Плагины → Доступные**, введите **felwood**, выберите **felwood-bridge** и нажмите кнопку установки. Перезапустите Tabby и нажмите **Felwood Bridge** на панели инструментов. [Пакет в npm](https://www.npmjs.com/package/tabby-felwood-bridge)

Чтобы скачать архив npm, выполните `npm pack tabby-felwood-bridge`. Для ручной установки из ZIP:

1. Скачайте из [GitHub Releases](https://github.com/felwood-img/tabby-felwood-bridge/releases/latest) файл `tabby-felwood-bridge-<version>.zip` и распакуйте его.
2. В Tabby откройте **Settings → Plugins → Open Plugins Directory**. Поместите папку `tabby-felwood-bridge` со всем содержимым в подкаталог `node_modules` каталога плагинов. Если `node_modules` отсутствует, создайте его. Проверьте, что файл плагина лежит по пути `node_modules/tabby-felwood-bridge/package.json`.
3. Перезапустите Tabby и нажмите кнопку **Felwood Bridge** на панели инструментов.

## Работа с файлами

- В каждой панели можно выбрать «Мой компьютер» или существующий SSH-профиль Tabby. Кнопка **+** открывает ещё одно подключение на той же стороне.
- **Shift+Tab** меняет активную панель. **F5** копирует выделение в противоположную панель, **F6** перемещает. Нижняя строка «Передачи» раскрывает прогресс и отмену операции.
- При совпадении имён можно заменить файл, пропустить его или сохранить оба. Флажок применяет выбор к остальным похожим конфликтам текущей операции.
- **F4** открывает удалённый файл в локальном редакторе. Для редактирования создаётся рабочая копия в `~/Downloads/Felwood Bridge`. В меню «Передачи» можно переключить автоматическую обратную загрузку на подтверждение.
- Для обычной передачи выберите **SFTP**. Режим **tar** передаёт папку потоком через системный OpenSSH. Он требует доступных команд tar и одноимённых SSH-псевдонимов в локальной конфигурации OpenSSH. Режим **Авто** выбирает способ для папки по её содержимому.

| Очередь во время копирования | Выбор при совпадении имён |
| --- | --- |
| ![Прогресс передачи](https://raw.githubusercontent.com/felwood-img/tabby-felwood-bridge/v0.2.0/screenshots/02-transfer.png) | ![Конфликт имён](https://raw.githubusercontent.com/felwood-img/tabby-felwood-bridge/v0.2.0/screenshots/03-conflict.png) |

На снимках используются вымышленные профили, файлы и данные прогресса. Подробнее о командах и возможностях см. в [FEATURES.md](https://github.com/felwood-img/tabby-felwood-bridge/blob/v0.2.0/FEATURES.md).

## Сборка из исходников

Установите Tabby 1.0.238 в `/Applications/Tabby.app`. Сборка использует типы из установленного приложения. Из корня репозитория с Node.js 22 и npm выполните:

```sh
npm ci
npm run build
```

Готовый пакет находится в `tabby-felwood-bridge/`.
