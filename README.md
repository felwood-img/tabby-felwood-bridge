# Felwood Bridge

[Русский](#русский)

Felwood Bridge is a two-pane file manager for Tabby. Open an SSH profile on each side, select files or folders, and press **F5** to copy them between servers. Data streams through your Mac. Private keys stay on your computer, and the transfer requires no temporary file on its SSD.

![Two panes with demo profiles](screenshots/01-panels.png)

## Install from npm in Tabby

Open **Settings → Plugins → Available**, search for **felwood**, select **felwood-bridge**, and click **Get**. Restart Tabby and click **Felwood Bridge** in the toolbar. Version 0.1.0 was tested with Tabby 1.0.238 on Apple Silicon. [Package on npm](https://www.npmjs.com/package/tabby-felwood-bridge)

To download the npm archive directly, run `npm pack tabby-felwood-bridge@0.1.0`. For manual installation, you can also download the [release ZIP](https://github.com/felwood-img/tabby-felwood-bridge/releases/download/v0.1.0/tabby-felwood-bridge-0.1.0.zip). Extract its `tabby-felwood-bridge` folder into the `node_modules` subdirectory of Tabby’s plugins folder (**Settings → Plugins → Plugins folder**). Create `node_modules` if needed, then restart Tabby.

## Using the file manager

- Choose **My Computer** or a saved SSH profile in either pane. **+** adds another independent connection on that side.
- **Shift+Tab** switches panes. **F5** copies the selection to the other pane and **F6** moves it. Expand **Transfers** for progress and cancellation.
- If a name already exists, replace the file, skip it, or keep both. You can apply your choice to similar conflicts for the rest of the operation.
- **F4** opens a remote file in your editor using a working copy in `~/Downloads`. In **Transfers**, choose automatic upload after saving or confirmation before uploading.
- Choose **SFTP** for ordinary transfers. **tar** streams a directory through OpenSSH and requires GNU tar on both servers and matching aliases in your Mac’s SSH configuration. **Auto** chooses based on directory contents.

| Transfer progress | Name conflict |
| --- | --- |
| ![Transfer queue](screenshots/02-transfer.png) | ![Name conflict](screenshots/03-conflict.png) |

Screenshots use fictional profiles, files and progress values. See the [feature guide](FEATURES.md), [architecture notes](ARCHITECTURE.md) and [interface checks](design-qa.md).

## Build from source

Install Tabby 1.0.238 at `/Applications/Tabby.app`. The build uses the type definitions bundled with Tabby. From the repository root, with Node.js 22 and npm, run:

```sh
npm ci
npm run build
```

The built plugin is in `tabby-felwood-bridge/`.

## Русский

Felwood Bridge — двухпанельный файловый менеджер для Tabby. Откройте SSH-профиль слева, другой профиль справа и нажмите **F5**, чтобы скопировать выделенные файлы или папки между серверами. Данные проходят через Mac потоком. Приватные ключи остаются на компьютере, промежуточный файл для такого копирования не создаётся.

![Две панели с демонстрационными профилями](screenshots/01-panels.png)

## Установка версии 0.1.0

Проверено на macOS с Apple Silicon в Tabby 1.0.238. Откройте **Настройки → Плагины → Доступные**, введите **felwood**, выберите **felwood-bridge** и нажмите кнопку установки. Перезапустите Tabby и нажмите **Felwood Bridge** на панели инструментов. [Пакет в npm](https://www.npmjs.com/package/tabby-felwood-bridge)

Чтобы скачать архив npm, выполните `npm pack tabby-felwood-bridge@0.1.0`. Для ручной установки из ZIP:

1. Скачайте из [GitHub Releases](https://github.com/felwood-img/tabby-felwood-bridge/releases/tag/v0.1.0) файл `tabby-felwood-bridge-0.1.0.zip` и распакуйте его.
2. В Tabby откройте **Settings → Plugins → Open Plugins Directory**. Поместите папку `tabby-felwood-bridge` со всем содержимым в подкаталог `node_modules` каталога плагинов. Если `node_modules` отсутствует, создайте его. Проверьте, что файл плагина лежит по пути `node_modules/tabby-felwood-bridge/package.json`.
3. Перезапустите Tabby и нажмите кнопку **Felwood Bridge** на панели инструментов.

## Работа с файлами

- В каждой панели можно выбрать «Мой компьютер» или существующий SSH-профиль Tabby. Кнопка **+** открывает ещё одно подключение на той же стороне.
- **Shift+Tab** меняет активную панель. **F5** копирует выделение в противоположную панель, **F6** перемещает. Нижняя строка «Передачи» раскрывает прогресс и отмену операции.
- При совпадении имён можно заменить файл, пропустить его или сохранить оба. Флажок применяет выбор к остальным похожим конфликтам текущей операции.
- **F4** открывает удалённый файл в локальном редакторе. Для редактирования создаётся рабочая копия в `~/Downloads`. В меню «Передачи» можно переключить автоматическую обратную загрузку на подтверждение.
- Для обычной передачи выберите **SFTP**. Режим **tar** передаёт папку потоком через системный OpenSSH. Он требует доступных команд tar и одноимённых SSH-псевдонимов в локальной конфигурации OpenSSH. Режим **Авто** выбирает способ для папки по её содержимому.

| Очередь во время копирования | Выбор при совпадении имён |
| --- | --- |
| ![Прогресс передачи](screenshots/02-transfer.png) | ![Конфликт имён](screenshots/03-conflict.png) |

На снимках используются вымышленные профили, файлы и данные прогресса. Подробнее о командах и возможностях см. в [FEATURES.md](FEATURES.md).

## Сборка из исходников

Установите Tabby 1.0.238 в `/Applications/Tabby.app`. Сборка использует типы из установленного приложения. Из корня репозитория с Node.js 22 и npm выполните:

```sh
npm ci
npm run build
```

Готовый пакет находится в `tabby-felwood-bridge/`.
