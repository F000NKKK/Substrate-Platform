# Установщик

[English](installer.md) | Русский | [简体中文](installer.zh-CN.md)

Контекст `installer` — переиспользуемое ядро установщика в стиле Visual Studio Installer: продукты состоят из нагрузок и компонентов; каталог версий обновляется из источников, выбор превращается в план, выполнение планов сопровождается прогрессом, паузой и отменой. Идентификаторы, платформы, версии, источники, ошибки и события типизированы.

## Крейты

| Крейт | Слой | Назначение |
|---|---|---|
| [substrate-installer-domain](../crates/substrate-installer-domain/README.ru.md) | domain | Чистые типы и правила без I/O, async и serde. |
| [substrate-installer-app](../crates/substrate-installer-app/README.ru.md) | app | Сценарии и порты; тесты на подменных адаптерах. |
| [substrate-installer-http](../crates/substrate-installer-http/README.ru.md) | infra | GitHub, теги, crates.io, toolchain; возобновляемая загрузка, SHA-256, ETag-кеш, передаваемый токен. |
| [substrate-installer-data](../crates/substrate-installer-data/README.ru.md) | infra | Каталог и Needs в текстовом Substrate Data; BinaryInstalledStore сохраняет бинарный инвентарь атомарно; ошибки с путём, строкой, столбцом и кодом SD. |
| [substrate-installer-process](../crates/substrate-installer-process/README.ru.md) | infra | Rustup и Cargo, детектор установленных инструментов; вывод, пауза, отмена дерева процессов и bootstrap rustup. |
| [substrate-installer-archive](../crates/substrate-installer-archive/README.ru.md) | infra | ZIP, tar.gz, tar.xz, Debian: файл или поток, безопасное извлечение, сохранение обычных разрешений и ссылок. |
| [substrate-installer-fs](../crates/substrate-installer-fs/README.ru.md) | infra | HomeLayout, staging, атомарное размещение с сохранением старого каталога до замены, платформенные программы и ярлыки. |

Корень композиции выбирает адаптеры и передаёт каталог, токен, хост и директорию установки.

## Предметная модель

| Модуль | Типы и правила |
|---|---|
| ids | ComponentId, ProductId, WorkloadId, GroupId: строчные ASCII, цифры, точка, дефис, подчёркивание; ItemId. |
| texts | Label, Description, IconRef, ProgramName с валидацией. |
| versions | Version (допускает 1.99, v0.6.1, 21.0.5+11; не-semver упорядочивается как текст перед semver), VersionRequirement. |
| platforms | Os, Arch, PlatformTag, PlatformAssets, SystemLibrary, Host. |
| releases | Release, Asset, Sha256, AssetName, AssetSuffix, HttpUrl, PublishedAt, ArchiveKind. |
| sources | Source: GithubRelease, GitTag, CratesIo, Rustup, RustTargets; SystemPackage, SourceKind. |
| channel | Catalog проверяет уникальность ID, ссылки и циклы требований; Product, Workload, Component, Group, Installer, Item. |
| choice | Selection, Why — причины выбора каждого компонента. |
| changes | Change: установка, обновление, удаление; dependency_order и derive. Найденные системные компоненты не удаляются. |
| planning | Plan, Mode. |
| compat | Needs, Chosen, Conflict, check. |
| inventory | Installed, InstalledSet, Found, Origin. |
| events | Event, Outcome. |

Adoptium и zig не входят в Source; новый вид источника требует варианта и поддержки портов.

## Сценарии

`listing::compatible` получает совместимые версии одного элемента, `listing::newest` возвращает Available для каталога и ошибки источников. `plans` строит `for_selection`, `for_program`, `for_removal`, проверяет `conflicts` и выполняет `survey` инвентаря.

`Installer::apply(&plan, options, &cancel)` отправляет Started, перед каждым изменением проверяет отмену, выполняет операцию, сохраняет результат и сообщает Installed или Removed; завершает Finished с Outcome (completed, cancelled, failed). При первой ошибке останавливается; уже сделанные изменения записаны.

- InstallWhileDownloading: архив компонента распаковывается в staging по мере загрузки с помощью Downloader::stream и Unpacker::unpack_stream; затем staging размещается на месте. Остальные загрузки сначала завершаются.
- DownloadAllThenInstall: все файлы скачиваются до начала установки; ошибка загрузки не изменяет систему.
- Обновление устанавливает новую версию, затем удаляет старую, кроме случая замены на месте (rustup/Cargo). У продукта удаляются остальные версии.
- Продукты и сам установщик передаются платформенному ProductInstaller.
- Загрузки удаляются из кеша, кроме DownloadCache::Keep.

## Порты

| Порт | Методы | Роль |
|---|---|---|
| ReleaseSource | releases | Версии, новые первыми. |
| Downloader | download, stream | Возобновление, целостность, отмена, прогресс. |
| Unpacker | unpack_file, unpack_stream | Безопасное извлечение в staging. |
| InstalledStore | read, write | Инвентарь. |
| ToolRunner | run | Типизированная команда инструмента. |
| InstallLayout | destination, cache_file, staging | Чистые решения о размещении. |
| InstallFiles | promote, remove | Перемещение и удаление. |
| ProductInstaller | install, remove, forget_other_versions | Платформенная установка. |
| SystemDetector | detect | Обнаружение установленных инструментов и компонентов. |
| EventSink | emit | События прогресса. |

Порты блокирующие Send + Sync; работа идёт в фоновом потоке. Каждый порт имеет собственную типизированную ошибку, сохраняющую причину адаптера. Точные сигнатуры: [API портов](https://docs.rs/substrate-installer-app/latest/substrate_installer_app/ports/).

CancelToken проверяется между блоками работы; при паузе ожидает, при отмене возвращает ошибку. ToolCommand типизирован; адаптер строит командную строку, при необходимости получает rustup и управляет группой процесса.

## Интеграция и границы

Движок выделен из Yog Installer. Продукт владеет каталогом, новостями и UI; фактическое подключение адаптеров проверяется по его зависимостям. Needs читает адаптер после загрузки манифеста, имя которого задаёт Catalog::manifest; plans::conflicts получает уже разобранные данные. Host также предоставляет адаптер. Неизвестные виды Source отвергаются parse_catalog с указанием строки и типа. Новости разработчиков можно построить на compatible, но они не являются частью listing.

Linux: приватная Debian-установка находит иконки в usr/share/icons/hicolor/&lt;size&gt;/apps/&lt;program&gt;.png, если root icon.png отсутствует. Ярлык использует абсолютный путь к иконке. Исправление присутствует в substrate-installer-fs 0.1.4.

Substrate 0.7 обновляет архивный адаптер до lzma-rust2 0.26; распаковка tar.xz и Debian сохраняет ограничения путей и ссылок. Интеграция продукта не меняется. См. [архивный адаптер](../crates/substrate-installer-archive/README.ru.md) и [аудит зависимостей](dependency-audit.ru.md).
