# Felwood Bridge for Tabby 1.0.238

[Русский](#русский)

These notes record the original design, prototype and acceptance plan. For the released interface, see the [feature guide](FEATURES.md).

## Design

A Felwood Bridge tab contains two panes. Each pane selects a Tabby profile and owns its SSH connection and current directory. The Mac reads SFTP blocks from one session and writes them to the other. The source server needs no access to the destination. Tabby authenticates and verifies host keys on the Mac. The plugin creates no intermediate local file during copying. macOS manages swap independently.

## Development environment and build

Initial investigation used macOS 27.2.1 arm64, Tabby 1.0.238 in /Applications, Git 2.54.0, Command Line Tools and OpenSSH 10.5p1. The original development PATH exposed Node 24.22.3 and pnpm, but lacked npm, yarn, tsc and brew. The project directory started empty.

The initial plan selected project-local Node 22.x arm64 and Yarn Classic 1.22.x based on upstream CI. The Tabby release lockfile specifies Angular 15.2.10, RxJS 7.8.2, TypeScript 4.9.5, webpack 5.110.3, webpack-cli 5.1.4, ts-loader 9.6.2 and Electron 43.7.0. Build against the installed SDK or the matching release tag. The installed tabby-core and tabby-ssh manifests report 1.0.231-nightly.0 although the app reports 1.0.238. At runtime the host supplies Angular, RxJS, Tabby packages and native russh. The [README](README.md) gives the npm build commands used for the released plugin.

The official Clippy plugin illustrates the package entry point, tabby-plugin keyword and default NgModule export. Clippy’s dependencies target Angular 12. The bundled Linkifier plugin shows provider registration for this release. TABBY_PLUGINS enables local development in a separate app instance. [Upstream guide](https://github.com/Eugeny/tabby/blob/v1.0.238/HACKING.md) · [Clippy](https://github.com/Eugeny/tabby-clippy) · [Linkifier](https://github.com/Eugeny/tabby/blob/v1.0.238/tabby-linkifier/src/index.ts) · [Release lockfile](https://github.com/Eugeny/tabby/blob/v1.0.238/yarn.lock)

## Profiles and independent connections

1. Use ProfilesService.getProfiles() and retain concrete SSH profiles with IDs. Copy the selected profile and its inherited options. Tabby’s openNewTabForProfile() uses getConfigProxyForProfile(). The plugin needs no direct access to private keys, the password vault or the configuration file.
2. The initial prototype used an SSH tab per pane to retain Tabby’s host verification, password and MFA prompts. Set reuseSession and agentForward to false on the copy. Check forwarding separately for jump hosts. This prototype exposed two auxiliary tabs and could require shell access. SFTP-only servers require separate testing.
3. Wait for authentication before taking sshSession from the returned SSHTabComponent. Handle login cancellation and tab closure. Verify different SSHSession objects even for the same profile, then call openSFTP() on each. SSHMultiplexerService.getSession() looks up existing sessions using a key that omits the profile ID. Calling openSFTP() twice on one session returns the same cached russh.SFTP.
4. Tie each pane to its own transport. On disconnect, cancel affected work and keep the other pane available. Close only plugin-owned resources. SFTPSession exposes closed$ but no separate channel close method in this release. The prototype therefore used the transport lifecycle. The root of tabby-ssh does not export SSHSession. The initial design left standalone connections for further investigation.

The installed tabby-ssh/src tree matched tag v1.0.238 at commit 54869e108aaa336fdd01bc4de5b160fd8feccf7b. [Profiles](https://github.com/Eugeny/tabby/blob/v1.0.238/tabby-core/src/services/profiles.service.ts) · [Connection setup](https://github.com/Eugeny/tabby/blob/v1.0.238/tabby-ssh/src/components/sshTab.component.ts) · [SFTP sessions](https://github.com/Eugeny/tabby/blob/v1.0.238/tabby-ssh/src/session/ssh.ts)

## Transfer and failure handling

The proposed transfer service takes two sessions and two remote POSIX paths in either direction. Open a regular source for reading and create a unique temporary destination file exclusively. Verify numeric open flags against the bundled russh version. Await each read and write before counting acknowledged bytes and reading again. Tabby requests up to 256 KiB per read. One active transfer bounds application memory to a block plus transport buffers.

At EOF, compare bytes written with the source size, close the handles, and rename at the destination. The initial proposal skipped existing targets by default and called for testing a competing file created between the check and rename. Use a different publication mechanism if the server cannot protect that file. Tabby’s upload() removes existing targets before renaming, hence the custom open() loop. On failure or cancellation close handles in finally and attempt to remove only the incomplete file created by the transfer. Report its path if disconnection prevents confirmed cleanup. [Tabby file operations](https://github.com/Eugeny/tabby/blob/v1.0.238/tabby-ssh/src/session/sftp.ts)

Traverse directories on demand with readdir and mkdir, including empty directories. Filter dot entries and names containing separators. The initial scope skipped symbolic links with a message and called for identifying special files before opening. Reject copying a directory into itself or its descendants, including different profiles for one host. Restrict operations when tree identity cannot be established reliably. Completed files survive cancellation. Permission and timestamp preservation were outside the initial content-copy guarantee.

## Transport comparison

| Property | Tabby SFTP | System scp -3 |
| --- | --- | --- |
| Route | Two Mac connections with application-controlled block size | Remote-to-remote through a local process with no intermediate SSD copy |
| Credentials | Tabby profiles, login and trust prompts | OpenSSH configuration, agent and known_hosts. Tabby vault entries and profile IDs are not automatically used |
| Browsing | Reuses the pane connections | Requires a separate browsing mechanism |
| Progress and failure | Acknowledged bytes, cancellation between blocks, custom conflicts | Process status and diagnostics with less per-file control |
| Directories and links | Plugin controls traversal | scp -r follows symbolic links |
| Use | Primary prototype transport | Benchmark on two OpenSSH-accessible hosts |

Use modern SFTP mode and explicit -3 for the baseline. The -R option moves execution to the source and requires authentication from that host. Disable ForwardAgent for measurements. [OpenSSH scp manual](https://man.openbsd.org/scp.1)

## Original acceptance plan

1. Build with local tools and load through TABBY_PLUGINS. Verify that Tabby opens the tab and injects its services without duplicating Angular.
2. Add profile selection and listings. Test different profiles, the same profile twice, host-key refusal, reconnecting and disconnecting one side. Test MFA, jump hosts and shell-less servers separately if required.
3. Copy in both directions and compare endpoint SHA-256 for empty and large files. Measure memory usage, check for local content files and benchmark scp -3 on the same pair.
4. Add recursion, progress, cancellation and conflicts. Exercise empty directories, links, Unicode, denied access, a full destination disk, racing destination creation and loss of either connection. Check original-file integrity and temporary-file cleanup.
5. Complete pane controls, direction selection, queue and Russian messages. Check responsiveness, per-file results and cleanup of owned connections when closing.

The initial analysis itself did not build or launch the prototype, transfer live files, or read user profiles or secrets.

## Streaming directories with tar

Select a directory and choose tar for a manual copy. Auto is the default. The prototype inventories the tree through SFTP and selects tar for two or more files averaging at most 256 KiB. Other trees and individual files use SFTP. Manual selection overrides this initial heuristic. Both servers need SSH command execution and GNU tar. Uncompressed output from tar on the source flows through the Mac into tar on the destination. Backpressure limits reads when writes lag. After both commands succeed the plugin renames the working directory. On failure it reports the path that remains.

This mode uses two system OpenSSH processes. Each Tabby profile needs a matching OpenSSH alias, a local key or agent and a trusted host key. The plugin verifies the alias address against the connected profile, takes the username and port from the session, and disables agent forwarding. Set FELWOOD_BRIDGE_SSH_CONFIG to an absolute path for a separate configuration, or FELWOOD_BRIDGE_CONTROL_PATH to reuse OpenSSH connections via ControlPath. The directory must be reachable at the same path through SFTP and the shell.

## Русский

Пакет плагина — `tabby-felwood-bridge`.

## Решение

Одна вкладка Felwood Bridge содержит две панели. Каждая выбирает профиль Tabby, хранит свой текущий удалённый каталог и использует собственное SSH-соединение. При копировании Mac читает блок из SFTP одной панели и записывает его в SFTP другой. Источнику не требуется доступ к получателю. Аутентификацию и проверку ключа хоста выполняет Tabby на Mac. Прикладных временных файлов на Mac нет. Это гарантия поведения плагина, а управление swap остаётся за macOS.

## Окружение и сборка

На проверенном Mac установлены macOS 27.2.1 arm64, Tabby 1.0.238 в /Applications, Git 2.54.0, Command Line Tools, системные ssh и scp из OpenSSH 10.5p1. В PATH среды разработки обнаружены Node 24.22.3 из ChatGPT.app и резервный pnpm из среды Codex. npm, yarn, tsc и brew в этом PATH отсутствуют. Каталог проекта до анализа был пуст.

Для сборки выбрать локальный Node 22.x arm64 по CI релиза и Yarn Classic 1.22.x под проектом. Зафиксировать точные версии инструментов и lock-файл при первой сборке. Версии из yarn.lock релиза — Angular 15.2.10, RxJS 7.8.2, TypeScript 4.9.5, webpack 5.110.3, webpack-cli 5.1.4, ts-loader 9.6.2. Electron 43.7.0 указан в lock-файле хоста. Для запуска использовать установленный Tabby. Для типов брать SDK из его builtin-plugins или соответствующей сборки тега. Версия в локальных package.json tabby-core и tabby-ssh — 1.0.231-nightly.0 при версии приложения 1.0.238. Подстановка версии приложения в диапазон npm-зависимостей ненадёжна. Angular, RxJS и пакеты Tabby должны разрешаться из хоста при исполнении. Нативный russh поставляет сам Tabby. Совместимость предложенной сборочной конфигурации пока проверена по исходникам и версиям, запуск сборки входит в следующий этап.

У официального tabby-clippy можно взять структуру пакета с main в dist, ключевым словом tabby-plugin и экспортом NgModule по умолчанию. Его зависимости рассчитаны на Angular 12. Актуальный образец регистрации Angular-провайдеров для нашего релиза есть в tabby-linkifier. Для разработки предусмотрена загрузка через переменную TABBY_PLUGINS при отдельном запуске приложения. [Руководство релиза](https://github.com/Eugeny/tabby/blob/v1.0.238/HACKING.md) · [Пример Clippy](https://github.com/Eugeny/tabby-clippy) · [Linkifier](https://github.com/Eugeny/tabby/blob/v1.0.238/tabby-linkifier/src/index.ts) · [Версии сборки](https://github.com/Eugeny/tabby/blob/v1.0.238/yarn.lock)

## Профили и независимость соединений

1. Получить список через ProfilesService.getProfiles(), оставить конкретные профили типа ssh, исключить шаблоны. Для подключения взять копию выбранного профиля, сохранить идентификатор и наследуемые параметры. Штатный openNewTabForProfile() применяет getConfigProxyForProfile(). Плагину не требуется читать конфигурационный файл, хранилище паролей или приватные ключи.
2. Для первого прототипа открыть по обычной SSH-вкладке на панель через openNewTabForProfile(). Так остаются доступны штатные запросы пароля, MFA и доверия ключу хоста. В копии параметров задать reuseSession=false и agentForward=false. Проверить действующие параметры и при наличии jump host учесть его собственные настройки проброса агента. Не менять сохранённый профиль. При таком подходе видны две вспомогательные вкладки, а серверу может потребоваться разрешить shell. Для серверов только с SFTP нужна отдельная проверка.
3. После аутентификации взять sshSession именно возвращённого SSHTabComponent. Открытие вкладки само по себе не означает готовность транспорта. Обработать отмену входа и закрытие вкладки во время ожидания. Проверить различие объектов SSHSession даже при выборе одного профиля дважды. Затем вызвать openSFTP() на каждом. SSHMultiplexerService.getSession() только ищет зарегистрированное соединение, причём ключ поиска не включает ID профиля. Два последовательных вызова openSFTP() на одном SSHSession используют один кэшированный russh.SFTP.
4. Привязать время жизни панели к её SSH-вкладке. При разрыве отменять связанные задания, сохраняя вторую панель доступной. Закрывать только созданные Felwood Bridge ресурсы. Публичный SFTPSession имеет closed$, отдельного метода close() для канала в этой версии нет. Для MVP использовать жизненный цикл собственного транспорта. SSHSession не экспортирован из корня tabby-ssh. Путь к полностью автономному подключению без терминальных вкладок потребует отдельной проверки или расширения API Tabby.

Проверено по тегу v1.0.238, коммит 54869e108aaa336fdd01bc4de5b160fd8feccf7b. Дерево tabby-ssh/src установленного приложения совпало с тегом. [Профили](https://github.com/Eugeny/tabby/blob/v1.0.238/tabby-core/src/services/profiles.service.ts) · [Создание соединения](https://github.com/Eugeny/tabby/blob/v1.0.238/tabby-ssh/src/components/sshTab.component.ts) · [Открытие SFTP](https://github.com/Eugeny/tabby/blob/v1.0.238/tabby-ssh/src/session/ssh.ts)

## Передача и поведение при сбое

Сервис передачи принимает две сессии и два удалённых POSIX-пути независимо от направления. Для обычного файла открыть источник на чтение и уникальный временный файл на сервере назначения с эксклюзивным созданием. До реализации сверить числовые флаги open() с поставляемой версией russh. В цикле дождаться read(), затем write(chunk), обновить счётчик подтверждённых байтов и только потом читать дальше. Обёртка Tabby запрашивает до 256 КиБ за чтение. Это ограничивает объём данных активного цикла одним блоком плюс внутренние буферы транспорта. Для первой версии выполнять одну передачу за раз.

При EOF сверить число записанных байтов с исходным размером, закрыть оба дескриптора и завершить запись переименованием на получателе. По умолчанию пропускать существующие цели. Проверить на поддерживаемых серверах, что операция публикации откажет при появлении одноимённого файла между проверкой и rename. При отсутствии такой гарантии отключить публикацию этим способом до выбора безопасного механизма. Штатный upload() сам удаляет существующую цель перед rename, поэтому движку Felwood Bridge нужен свой цикл через open(). При отмене или ошибке закрыть дескрипторы в finally и попытаться удалить только собственный неполный файл. После потери связи показать путь оставшегося файла, если очистка не подтверждена. [Файловые операции релиза](https://github.com/Eugeny/tabby/blob/v1.0.238/tabby-ssh/src/session/sftp.ts)

Для каталогов обходить readdir по мере надобности, создавать каталоги через mkdir, включая пустые. Отбрасывать компоненты «.» и «..» и имена с разделителем. В первой версии пропускать символьные ссылки с сообщением. Проверить распознавание специальных файлов до открытия. Исключить копирование каталога в него самого и в подкаталог на том же сервере, в том числе при разных профилях одного узла. Пока идентичность дерева нельзя надёжно установить, ограничить такие операции. Завершённые файлы сохраняются при отмене дерева. Права и временные метки не входят в первоначальную гарантию копирования содержимого.

## Сравнение транспортов

| Свойство | SFTP в Tabby | Системный scp -3 |
|---|---|---|
| Маршрут содержимого | Два соединения с Mac, размер прикладного блока контролирует плагин | Передача между удалёнными узлами через локальный процесс, промежуточная копия на SSD не нужна |
| Доступ | Профили, процедуры входа и доверия Tabby | Учётные данные, агент, known_hosts и конфигурация OpenSSH. Vault и ID профиля Tabby автоматически не используются |
| Две панели | Просмотр каталогов и передача через те же соединения | Для просмотра нужен отдельный механизм |
| Прогресс и сбои | Подтверждённые байты, отмена между блоками, собственные правила конфликтов | Статус процесса и диагностика, меньше контроля над отдельными файлами |
| Каталоги и ссылки | Политика обхода задаётся плагином | scp -r следует символьным ссылкам |
| Применение | Основной механизм MVP | Эталон для сравнения на двух доступных через OpenSSH тестовых узлах |

В системном варианте использовать современный режим SFTP и явно указывать -3. Опция -R меняет место запуска копирования и требует аутентификации с исходного узла. Для измерений отключить ForwardAgent. [Руководство OpenSSH scp](https://man.openbsd.org/scp.1)

## План и критерии готовности

1. Собрать минимальную вкладку с локальными инструментами и загрузить через TABBY_PLUGINS. Критерий — установленный Tabby открывает вкладку и внедряет свои сервисы без дублирования Angular.
2. Подключить выбор профилей и чтение каталогов. Проверить два разных профиля, один профиль дважды, отказ в доверии ключу, повторное подключение и отключение одной стороны. Отдельно проверить MFA, jump host и сервер без shell, если такие профили нужны.
3. Скопировать один файл в обе стороны между тестовыми серверами. Сверить SHA-256 на конечных узлах для пустого и большого файла. Во время крупной передачи измерить память процесса и проверить файловые операции на Mac на отсутствие локального файла с содержимым. Замерить скорость на той же паре узлов через scp -3.
4. Добавить обход каталогов, прогресс по файлам, отмену и обработку конфликтов. Проверить пустые каталоги, ссылки, Unicode, отсутствие прав, заполненный диск получателя, появление цели во время передачи и обрыв каждой стороны. Проверить сохранность существующего файла и очистку временного.
5. Завершить двухпанельное управление, выбор направления, очередь и русские сообщения. Приёмка — обе панели остаются отзывчивыми, операция показывает конечный результат по каждому файлу, закрытие Felwood Bridge освобождает принадлежащие ему соединения.

В рамках анализа сборка, запуск экспериментального плагина и передача между живыми серверами не выполнялись. Пользовательские профили и секреты для анализа не читались.

## Передача каталога через tar в прототипе

Выберите папку в подключённой панели, способ «tar» и кнопку копирования. По умолчанию выбран «Авто». Плагин обходит дерево по SFTP и использует tar для двух и более файлов со средним размером до 256 КиБ включительно. Для остальных деревьев и одиночных файлов используется SFTP. Порог служит исходной эвристикой. При ручном выборе способа это правило не применяется. Оба сервера должны разрешать исполнение команд по SSH и иметь GNU tar. Поток без сжатия идёт из tar на источнике через Mac в tar на получателе. Обратное давление потока ограничивает чтение, когда запись на получателе отстаёт. Архив существует только в потоке. После успешного завершения обеих SSH-команд плагин переименовывает рабочий каталог в выбранное имя. При ошибке сообщает путь к оставшемуся рабочему каталогу.

Для этого режима используются два процесса системного OpenSSH. Каждому выбранному профилю Tabby нужен одноимённый псевдоним в конфигурации OpenSSH с локальным ключом или агентом и заранее доверенным ключом сервера. Плагин сверяет адрес псевдонима с адресом подключённого профиля, берёт из сессии имя пользователя и порт и отключает проброс агента. Для отдельной конфигурации при запуске Tabby задайте FELWOOD_BRIDGE_SSH_CONFIG с абсолютным путём к файлу. Для повторного использования уже открытых соединений OpenSSH можно указать FELWOOD_BRIDGE_CONTROL_PATH с путём ControlPath. Режим требует каталог, доступный по тому же пути и через SFTP, и в сеансе командной оболочки.
