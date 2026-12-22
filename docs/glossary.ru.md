# Глоссарий

[English](glossary.md) | Русский | [简体中文](glossary.zh-CN.md)

Единая терминология ограниченных контекстов Substrate Platform ([Craftbook §7.1](https://github.com/F000NKKK/craftbook/blob/main/rust/07-architecture-ddd.md#71-ubiquitous-language)). Термины API оставлены на английском для связи с кодом. См. [карту контекстов](context-map.ru.md).

## Сообщения (общее ядро)

| Термин API | Значение | В коде |
|---|---|---|
| Message | Текст пользователю: английский шаблон с подстановками {name} и значениями; ключ каталога переводов. | `substrate_message::Message` |
| Template | Английский текст сообщения, один раз объявленный в messages! модуля. | `messages!`, `*::messages::*` |
| Verbatim | Текст, который не переводится платформой, например вывод инструмента. | `Message::verbatim` |
| Error | Причина ошибки как типизированное перечисление контекста; преобразуется в Message на интерфейсе. | `substrate_git_domain::GitError`, `substrate_search_domain::SearchError`, `substrate_lsp_domain::LspError`, `substrate_dap_domain::DapError`, `substrate_workspace_fs::FsError`, `substrate_state_json::StateError`, `substrate_process::ProcessError`, `substrate_project_domain::ProjectError`, `substrate_workspace_domain::WorkspaceError`, `substrate_terminal_domain::TerminalError`, `substrate_run_toml::FileError` |

## Рабочее пространство

| Термин API | Значение | В коде |
|---|---|---|
| Workspace | Папки открытых проектов и выбранные файлы, доступные IDE. | `substrate_workspace_app::Workspace` |
| Roots | Снимок папок рабочего пространства для проверки путей в другом потоке. | `substrate_workspace_domain::Roots` |
| Current project | Показанный сейчас проект; в нём запускаются новые терминалы. | `Workspace::current` |
| Directory entry | Файл или папка одного уровня каталога. | `substrate_workspace_domain::DirectoryEntry` |
| Entry kind | Файл или директория. | `substrate_workspace_domain::EntryKind` |
| Directory watcher | Следит за указанными папками и выдаёт изменённые пути пакетами. | `substrate_workspace_fs::DirectoryWatcher` |
| Quiet period | Период без изменений перед отправкой пакета событий. | `substrate_workspace_fs::DEFAULT_QUIET` |
| Text view | Чтение бинарного формата продукта как текста и запись обратно. | `substrate_workspace_domain::TextView` |
| Text views | Набор TextView по расширениям, создаётся при запуске и передаётся читателям файлов. | `substrate_workspace_domain::TextViews` |

## Управление версиями

| Термин API | Значение | В коде |
|---|---|---|
| Repository status | Состояние Git Changes: ветка, head, upstream, изменения и операция. | `substrate_git_domain::status::RepoStatus`, `WorkingTree::status` |
| File change | Изменённый файл: путь, исходный путь и вид изменения. | `substrate_git_domain::status::FileChange` |
| Change kind | Изменён, добавлен, удалён, переименован, скопирован, изменён тип, неотслеживаемый, конфликт. | `substrate_git_domain::status::ChangeKind` |
| Operation | Merge, rebase, cherry-pick или revert, ожидающие завершения либо отмены. | `substrate_git_domain::status::Operation` |
| Discard | Отмена изменений до индекса или последней фиксации. | `substrate_git_app::changes::discard` |
| Commit mode, scope | Новая фиксация или amend; индекс либо все изменения. | `substrate_git_domain::commits::{CommitMode, CommitScope}` |
| Resolution | Продолжение или отмена текущей операции. | `substrate_git_domain::remotes::Resolution`, `substrate_git_app::syncing::resolve` |
| Remote operation | Fetch, pull, push, sync. | `substrate_git_domain::remotes::RemoteOperation`, `substrate_git_app::syncing::synchronize` |
| Integration | Слияние ветки с текущей или rebase на неё. | `substrate_git_domain::remotes::Integration` |
| Branch | Локальная или удалённо отслеживаемая ветвь и состояние отслеживания. | `substrate_git_domain::branches::Branch` |
| Branch source, checkout, delete mode | Переключение на локальную или удалённую ветку, checkout новой ветки, удаление только слитых или принудительное. | `substrate_git_domain::branches::{BranchSource, BranchCheckout, DeleteMode}` |
| Commit | Одна фиксация страницы истории. | `substrate_git_domain::commits::Commit` |
| Stash entry | Один элемент списка stash. | `substrate_git_domain::stashes::StashEntry` |
| Diff side | Одна сторона diff: ревизия, индекс или рабочее дерево. | `substrate_git_domain::diffs::DiffSide` |
| Diff texts | Обе стороны diff файла в виде текста. | `substrate_git_domain::diffs::DiffTexts` |
| Output | Строки длительной операции в окне Output. | `substrate_git_app::Output` |
| Write lock | Одна блокировка записи на хост предотвращает гонку за index.lock. | `substrate_git_app::WriteLock` |

## Поиск

| Термин API | Значение | В коде |
|---|---|---|
| Search query | Шаблон, регистр, целое слово, синтаксис, маска файлов, сгенерированный код; перечисления вместо флагов. | `substrate_search_domain::query::SearchQuery` |
| Matcher | Скомпилированный запрос поиска. | `substrate_search_domain::pattern::Matcher` |
| Replacement mode | Подстановка буквально или с раскрытием $1. | `substrate_search_domain::pattern::ReplacementMode` |
| Decoding | Некорректный UTF-8 заменяется при поиске или отвергается при замене. | `substrate_search_app::ports::Decoding` |
| Walk entry | Файл или папка, оставленные при обходе проекта. | `substrate_search_domain::project::WalkEntry` |
| Find, replace | Поиск и замена в файлах. | `substrate_search_app::{find, replace}` |
| File mask | Покрытие поиска: *.rs;*.toml, !*.lock. | `substrate_search_domain::pattern::FileMask` |
| Layout | Что исключается при обходе и где генерируемый код. | `substrate_search_domain::project::Layout` |
| Scope | Открытые документы или весь проект. | `substrate_search_domain::project::Scope` |
| Open document | Буфер редактора, используемый вместо файла на диске. | `substrate_search_domain::project::OpenDocument` |
| Line hit | Одна совпавшая строка в результатах поиска. | `substrate_search_domain::results::LineHit` |
| Find summary | Итог поиска. | `substrate_search_domain::results::FindSummary` |
| Replace summary | Что изменила замена всех совпадений. | `substrate_search_domain::results::ReplaceSummary` |

## Запуск

| Термин API | Значение | В коде |
|---|---|---|
| Task | Одна внешняя команда с выводом в журнал. | `substrate_run_domain::Task` |
| Task exit | Результат завершения задачи. | `substrate_run_domain::TaskExit` |
| Workflow | Именованные последовательные шаги, остановка при первой ошибке. | `substrate_run_app::workflow::run`, `substrate_run_app::workflow::Handle` |
| Workflow file | workflow.toml с именованными workflow и определениями шагов. | `substrate_run_domain::workflow::File`, `substrate_run_domain::workflow::Definition` |
| Step | Запуск команды или вложенного workflow. | `substrate_run_domain::workflow::Step` |
| Outcome | Результат workflow: успех, ошибка, отмена. | `substrate_run_domain::workflow::Outcome` |
| Log sink | Журнал с добавлением строк любым модулем. | `substrate_run_app::LogSink` |
| Log line, level | Строка журнала и уровень info, warn, error. | `substrate_run_domain::LogLine`, `substrate_run_domain::Level` |

## Терминал

| Термин API | Значение | В коде |
|---|---|---|
| Pty session | Оболочка на реальном системном псевдотерминале. | `substrate_terminal_app::ports::Session` |
| Terminal size | Количество строк и столбцов терминала. | `substrate_terminal_domain::TerminalSize` |
| Shell | Установленная оболочка, которую может запустить терминал. | `substrate_terminal_domain::Shell` |
| UTF-8 chunker | Преобразует произвольно разделённые байты в целые символы. | `substrate_terminal_domain::Utf8Chunker` |

## Языковой сервер

| Термин API | Значение | В коде |
|---|---|---|
| Language | Файлы языка и связанный сервер, если он имеется. | `substrate_lsp_domain::Language` |
| Languages | Языки продукта из TOML-каталога. | `substrate_lsp_domain::Languages` |
| Server definition | Способ запуска языкового сервера. | `substrate_lsp_domain::ServerDefinition` |
| Client | Соединение с одним действующим языковым сервером. | `substrate_lsp_app::Client` |
| Notification | Сообщение сервера без предварительного запроса. | `substrate_lsp_domain::Notification` |

## Адаптер отладки

| Термин API | Значение | В коде |
|---|---|---|
| Adapter | Адаптер отладки продукта: языки и способ запуска. | `substrate_dap_domain::Adapter` |
| Adapters | Адаптеры отладки продукта из TOML. | `substrate_dap_domain::Adapters` |
| Adapter definition | Способ запуска адаптера и параметры launch по умолчанию. | `substrate_dap_domain::AdapterDefinition` |
| Client | Соединение с запущенным адаптером. | `substrate_dap_app::Client` |
| Command | Запрос к адаптеру: launch, stackTrace и т. п. | `substrate_dap_domain::Command` |
| Event | Сообщение адаптера без запроса. | `substrate_dap_domain::Event` |
| Seq | Порядковый номер сообщения; ответ указывает номер запроса. | `substrate_dap_domain::Seq` |
| Debuggee | Отлаживаемая программа; disconnect завершает или оставляет её. | `substrate_dap_domain::Debuggee` |

## Модель проектов

| Термин API | Значение | В коде |
|---|---|---|
| Solution | Проекты и порядок их совместной сборки. | `substrate_project_domain::Solution` |
| Project | Содержимое проекта согласно его файлу. | `substrate_project_domain::Project` |
| Project entry | Проект в списке решения. | `substrate_project_domain::ProjectEntry` |
| Solution folder | Виртуальная папка дерева решения, отсутствующая на диске. | `substrate_project_domain::SolutionFolder` |
| Configuration | Конфигурация сборки на платформе, например Debug / Any CPU. | `substrate_project_domain::Configuration` |
| Section | Упорядоченные настройки формата вне модели. | `substrate_project_domain::Section` |
| Format | Чтение и запись файла решения или проекта; определяется продуктом. | `substrate_project_app::ports::SolutionFormat`, `substrate_project_app::ports::ProjectFormat` |
| Project standard | Вид проекта, определяемый по файлам-маркерам. | `substrate_project_domain::ProjectStandard` |

## Установщик

| Термин API | Значение | В коде |
|---|---|---|
| Catalog | Каталог проверяет уникальность ID, ссылки и циклы требований; адаптер заполняет CatalogParts. | `substrate_installer_domain::channel::{Catalog, CatalogParts, CatalogError}` |
| Product | Устанавливаемый целиком продукт, с программой запуска и рабочими нагрузками. | `substrate_installer_domain::channel::Product` |
| Installer entry | Сам установщик в собственном канале; обновляется первым. | `substrate_installer_domain::channel::Installer` |
| Workload | Именованный набор обязательных, рекомендуемых и необязательных компонентов. | `substrate_installer_domain::channel::Workload` |
| Component | Один устанавливаемый элемент с группой, требованиями и источником. | `substrate_installer_domain::channel::Component` |
| Group | Заголовок группы отдельных компонентов. | `substrate_installer_domain::channel::Group` |
| Item | Идентификатор компонента, продукта или установщика в каталоге. | `substrate_installer_domain::channel::Item`, `substrate_installer_domain::ids::ItemId` |
| Source | Источник и способ установки: GitHub release, git tag, crates.io, rustup toolchain или targets; non_exhaustive enum. | `substrate_installer_domain::sources::Source` |
| System package | Системный пакет, выбираемый вместо bundled, если подходят библиотеки хоста. | `substrate_installer_domain::sources::SystemPackage` |
| Release | Одна опубликованная версия с файлами. | `substrate_installer_domain::releases::{Release, Asset, Sha256}` |
| Platform tag | ОС и архитектура, например linux-x86_64. | `substrate_installer_domain::platforms::PlatformTag` |
| Host | Машина, для которой строится план: платформа и системные библиотеки. | `substrate_installer_domain::platforms::Host` |
| Version | Версия с мягким сравнением semver, заполнением пропусков и удалением v; не-semver упорядочивается как текст перед semver. | `substrate_installer_domain::versions::Version` |
| Version requirement | Условие на версию в синтаксисе semver. | `substrate_installer_domain::versions::VersionRequirement` |
| Selection | Выбор Modify: нагрузки, отключённые рекомендуемые, включённые необязательные и отдельные компоненты. | `substrate_installer_domain::choice::Selection` |
| Why | Причина включения компонента; определяет, можно ли снять выбор. | `substrate_installer_domain::choice::Why` |
| Change | Операция плана: установка, обновление или удаление. | `substrate_installer_domain::changes::Change` |
| Plan | Изменения с порядком зависимостей и выбранной версией каждого элемента. | `substrate_installer_domain::planning::Plan` |
| Mode | Установка во время загрузки или загрузка всех файлов до установки. | `substrate_installer_domain::planning::Mode` |
| Managed, system | Установщик может обновлять и удалять managed; системные компоненты обнаруживаются и остаются нетронутыми. | `substrate_installer_domain::inventory::{Origin, Found}` |
| Installed record | Запись элемент, версия, путь; набор читается и записывается целиком. | `substrate_installer_domain::inventory::{Installed, InstalledSet}` |
| Needs, conflict | Требования версии к другим компонентам и неудовлетворённое требование. | `substrate_installer_domain::compat::{Needs, Conflict, check}` |
| Manifest | Файл требований релиза, имя которого задаёт каталог. | `substrate_installer_domain::channel::Catalog::manifest` |
| Installer event | Событие шага для прогресса и результат завершения плана. | `substrate_installer_domain::events::{Event, Outcome}` |
| Available | Последняя совместимая версия каждого элемента и ошибки источников. | `substrate_installer_app::listing::Available` |
| Situation | Установленные и опубликованные версии, на основании которых строится план. | `substrate_installer_app::plans::Situation` |
| Installer (use case) | Применение плана к каталогу и хосту через адаптеры. | `substrate_installer_app::installing::Installer` |
| Cancel token | Пауза, продолжение и отмена операции из другого потока. | `substrate_installer_app::control::CancelToken` |
| Installer ports | Внешние операции: версии, загрузка, распаковка, записи, инструменты, расположение и перемещение, установка и обнаружение. | `substrate_installer_app::ports::*` |

## Состояние IDE

| Термин API | Значение | В коде |
|---|---|---|
| Workspace state | Состояние проекта в его приватной папке. | `substrate_state_json::WORKSPACE_FILE` |
| App state | Состояние приложения вне проекта. | `substrate_state_json::APP_STATE_FILE` |
| Private folder | Локальная папка продукта в проекте, исключённая из системы контроля версий. | `substrate_state_json::private_dir` |

## Хост

| Термин API | Значение | В коде |
|---|---|---|
| Host environment | Системное окружение запущенной программы, очищенное от переменных AppImage. | `substrate_process::host_environment` |
| Command domain | Группа команд хоста в плагине. | `commands::Domain` |
| Event | Именованное сообщение хоста в UI. | `events` |
| Port | Трейт app, реализуемый адаптером. | `substrate_git_app::ports::{WorkingTree, History, Diffs, Branches, Stashes, Remotes, Settings}` |
| Adapter | Инфраструктурный крейт, реализующий порты через внешний инструмент. | `substrate_git_gitcli::GitCli` |
| DTO | Структура serde интерфейсного слоя, отражающая предметный тип для передачи; имя оканчивается Dto. | `RepoStatusDto`, `DiscardItemDto` |

## Представление дизайн-системы

| Термин API | Значение | В коде |
|---|---|---|
| Design token | Именованное визуальное значение, общее для web и native. | `ui/src/infra/tokens/tokens.css`, `PlatformTheme` |
| Native widget adapter | Рендерер egui для переносимых хостов, без workflow приложения или WebView. | `substrate-ui-native` |

## Интеллектуальные функции редактора

| Термин API | Значение | В коде |
|---|---|---|
| Language intelligence provider | Провайдер автодополнения, документов и навигации для общего UI; провайдеры имеют порядок приоритета, следующий может ответить вместо первого. | `LanguageIntelligenceProvider`, `languageIntelligence` |
| Completion documentation | Сигнатура и документация выбранного результата вне списка; поддерживаемый сервер LSP может разрешить детали по запросу, не меняя вставку. | `completionDocumentation`, `completionItem/resolve` |
| Parameter Info | Анализатор передаёт сигнатуру, область активного параметра и документацию вызова; обновляется с курсором, вызывается Ctrl/Cmd+Shift+Space. | `signatureHelp`, `textDocument/signatureHelp` |
| Documentation reference | Markdown HTTP(S)-ссылка или диапазон, явно связанный языковым адаптером. Открытие кликом, примеры используют палитру и табуляцию редактора, переносы сохраняют отступ; inline код окрашивается, заданные ссылки сохраняются. | `documentationReferences`, `documentationCode` |
| Semantic snapshot | Роли и диапазоны анализатора для точной версии документа; редактор определяет стиль и отбрасывает устаревшие результаты. | `TextEditorProps.semanticSnapshot`, `SymbolRange` |
| XML vocabulary | Допустимые дочерние элементы, атрибуты, значения и документация; обычный XML поддерживает закрытие тегов и стандартные атрибуты. | `XmlSchema`, `xmlSchemaLanguage` |
| JSON schema association | Приложение передаёт схемы JSON; документ не вызывает сетевых запросов к неизвестным URL схем. | `JsonEditorProps.schemas` |
| CodeLens | Число ссылок или действие над объявлением, с локальным межстрочным интервалом. | `LspCodeLens`, `codeLensRows` |
| Document highlights | Диапазоны вхождений текущего документа, возвращённые языковым сервером. | `LspDocumentHighlight`, `documentHighlights` |
| Find references | Запрашивает ссылки на символ и показывает результаты сервера. | `findReferences`, `textDocument/references` |
| Client command | Объявленный псевдоним поддерживаемого общего действия редактора, а не произвольная команда. | `substrate_lsp_domain::{ClientCommand, ClientAction}` |
| Quick Actions | Действие сервера на диапазоне; единое контекстное меню. | `textDocument/codeAction`, `codeAction/resolve` |
| Preview Changes | Закрепляемый просмотр исходного и предлагаемого текста и назначения; до Apply запись не выполняется. | `RenamePreviewPanel` |
| Resource creation | Одно согласованное эксклюзивное создание без перезаписи. | `CreateFile`, `file_create_workspace` |
| Proposed semantic preview | Необязательные семантические токены предлагаемого текста без изменений сеанса. | `workspace/semanticTokensPreview` |
