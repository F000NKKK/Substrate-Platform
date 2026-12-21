# Миграция с крейта substrate-platform (волны 9–11)

[English](migration-waves-9-11.md) | Русский | [简体中文](migration-waves-9-11.zh-CN.md)

Корневой крейт substrate-platform и его Cargo features удалены. Контексты разделены на domain, app и адаптеры в [crates/](../crates). Слои и связи задаёт [CraftBook.toml](../CraftBook.toml), терминологию — [карта контекстов](context-map.ru.md). Фасада реэкспорта нет; продукт подключает нужные крейты из crates.io.

```toml
substrate-workspace-fs = "0.1.0"
```

Разделённые крейты начинались с 0.1.0; актуальные версии указаны в их README. substrate-host-contract и tauri-plugin-substrate сохранили имена, изменились цели features. Волны 5–8 перенесли run, process, git, search, message.

## Соответствие путей

| Старый (`substrate_platform::…`) | Новый |
|---|---|
| `sync::Locked`, `sync::ReadWrite` | `substrate_lock::{Locked, ReadWrite}` |
| `framing::{write_frame, read_frame}` | `substrate_framing::{write_frame, read_frame}` |
| `text_view::{TextView, TextViews}` | `substrate_workspace_domain::{TextView, TextViews}` |
| `workspace::Workspace` | `substrate_workspace_app::Workspace`, создаётся через `Workspace::new(Arc<dyn PathResolver>)`; дисковый адаптер — `substrate_workspace_fs::DiskPaths` |
| `Workspace::roots()` | `Workspace::boundary()` (возвращает `Boundary`, `Boundary::check`) |
| `workspace::{Roots, WorkspaceError}` | `substrate_workspace_domain::{Roots, WorkspaceError}`; `WorkspaceError::Unreadable` вариант-структура `{ reason }` |
| `fs::dir::{DirectoryEntry, EntryKind}` | `substrate_workspace_domain::{DirectoryEntry, EntryKind}` (без serde: DTO принадлежат плагину) |
| `fs::dir::{list, create_file, create, rename, remove, read_file, read_file_bytes, write_file, write_file_bytes, copy}` | `substrate_workspace_fs::dir::…` |
| `fs::{copy_new, read_text, FsError}`, `fs::watch::{DirectoryWatcher, DEFAULT_QUIET}` | `substrate_workspace_fs::{copy_new, read_text, FsError, DirectoryWatcher, DEFAULT_QUIET}` |
| `terminal::{TerminalSize, Shell, SessionOptions, Utf8Chunker}`, `terminal::PtyError` | `substrate_terminal_domain::{TerminalSize, Shell, SessionOptions, Utf8Chunker, TerminalError}` (`Shell::new(program, label)`) |
| `terminal::PtySession` | порт `substrate_terminal_app::ports::{PtyOpener, Session}`; `substrate_terminal_app::spawn_utf8`; адаптер `substrate_terminal_pty::PortablePty` |
| `terminal::{detect_shells, default_shell}` | `substrate_terminal_app::detect_shells` (port `ShellProbe`), `substrate_terminal_pty::{SystemShells, default_shell}` |
| `lsp::{Language, Languages, ServerDefinition, Notification, LspError}`, `lsp::uri` | `substrate_lsp_domain::…`; `Languages::get` теперь `Languages::find`; `ServerDefinition::initialization_options` — `Option<serde_json::Value>` |
| `lsp::Client` | `substrate_lsp_app::Client`; `Client::start(launcher, &server, cwd, log, on_notification)` принимает `&dyn ServiceLauncher` (используйте `substrate_run_process::SystemLauncher`) |
| `Languages` из TOML | `substrate_lsp_toml::parse_languages` |
| `dap::{AdapterId, Adapter, AdapterDefinition, Adapters, Command, Debuggee, EvaluateContext, Event, StopReason, ChangeReason, OutputCategory, FrameId, Seq, ThreadId, VariablesReference, DapError}` | `substrate_dap_domain::…` (ID и `Event` без serde) |
| `dap::Client` | `substrate_dap_app::Client`, запускается через `ServiceLauncher` |
| `dap::Event` как JSON | `substrate_dap_app::wire::{EventDto, decode_event}` (и `StopReasonDto`, `ChangeReasonDto`, `OutputCategoryDto`) |
| `Adapters` из TOML | `substrate_dap_toml::parse_adapters` |
| `project::{Solution, Project, ProjectEntry, SolutionFolder, Item, Reference, Configuration, ConfigurationMapping, ConfiguredProperties, Section, ProjectStandard, ProjectError}` | `substrate_project_domain::…` (без serde derive: формат сам преобразует файл в модель) |
| `project::{SolutionFormat, ProjectFormat}` | `substrate_project_app::ports::{SolutionFormat, ProjectFormat}` |
| `project::Formats` | `substrate_project_app::Formats` |
| `ProjectStandard` из файла | `substrate_project_toml::parse_standards` (`[[standard]]` таблицы с `id` и `detect_files`, в порядке обнаружения); ошибка файла — `ProjectError::InvalidStandards` |
| `project::messages`, `state::messages` | `substrate_project_domain::messages`, `substrate_state_json::messages`. Новый шаблон: `project.INVALID_STANDARDS` (добавлен в генерируемый UI и каталоги локалей) |
| `state::{read_json, write_json, private_dir, StateError, APP_STATE_FILE, WORKSPACE_FILE}` | `substrate_state_json::…` |
| `run::lock` помощник внутри `substrate-run-app` | `substrate_lock` |

В волне 9 появились `substrate_run_app::ports::{Service, ServiceLauncher}` для дочерних процессов с перенаправленным stdio; реализация — `substrate_run_process::SystemLauncher`.

## Cargo features

| Крейт | До | После |
|---|---|---|
| `substrate-platform` | `project`, `state`, `full`, … | удалён |
| `substrate-host-contract` | features перенаправлялись в `substrate-platform` | `dap`, `fs`, `git`, `lsp`, `project`, `search`, `state`, `terminal` подключают соответствующие крейты (`substrate-dap-domain`, `substrate-workspace-fs`, `substrate-git-domain`, `substrate-lsp-domain`, `substrate-project-domain`, `substrate-search-domain`, `substrate-state-json`, `substrate-terminal-domain`); `full` включает все |
| `tauri-plugin-substrate` | `dap`, `fs`, `git`, `lsp`, `search`, `state`, `terminal` переадресовывались в `substrate-platform` | те же имена, используют крейты выше; `tauri_plugin_substrate::Workspace` по-прежнему реэкспортируется |

## Волна 11

- CI проверяет `cargo clippy --workspace --all-targets --all-features -- -D warnings`; линты workspace настроены как deny.
- `Solution::mapping(project, configuration)` перенесён в `ProjectEntry::mapping(&self, configuration)`.
- LSP Client перемещает params при сборке JSON-RPC вместо копирования. В этой волне сигнатуры не менялись; последующие изменения инициализации см. в [0.5.0](releases/0.5.0.ru.md).
- DAP adapters плоский; Adapter, AdapterDefinition, AdapterId, Adapters экспортируются из корня крейта.
- `workflow::substitute` обобщён по hasher карты; `Message::arg` имеет #[must_use].
- serde derive вынесен из domain в wire таури-плагина, DAP и TOML-адаптеры.

## Проверки

`cargo llvm-cov --package substrate-platform` удалён; CI измеряет охват по отдельным крейтам (см. .github/workflows/quality.yml).
