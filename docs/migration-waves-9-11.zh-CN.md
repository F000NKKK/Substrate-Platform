# 从 substrate-platform crate 迁移（第 9–11 波）

[English](migration-waves-9-11.md) | [Русский](migration-waves-9-11.ru.md) | 简体中文

根 crate substrate-platform 及其 Cargo features 已移除。上下文拆分为 [crates/](../crates) 中的 domain、app 和适配器。层及允许关系见 [CraftBook.toml](../CraftBook.toml)，术语见 [上下文图](context-map.zh-CN.md)。不再提供重新导出的 facade；产品从 crates.io 选择所需 crates。

```toml
substrate-workspace-fs = "0.1.0"
```

拆分后的 crates 从 0.1.0 开始，当前版本见各 README。substrate-host-contract 和 tauri-plugin-substrate 保留名称，feature 的目标已调整。第 5–8 波已迁移 run、process、git、search、message。

## 路径对照

| 旧路径（`substrate_platform::…`） | 新路径 |
|---|---|
| `sync::Locked`, `sync::ReadWrite` | `substrate_lock::{Locked, ReadWrite}` |
| `framing::{write_frame, read_frame}` | `substrate_framing::{write_frame, read_frame}` |
| `text_view::{TextView, TextViews}` | `substrate_workspace_domain::{TextView, TextViews}` |
| `workspace::Workspace` | `substrate_workspace_app::Workspace`, 通过 `Workspace::new(Arc<dyn PathResolver>)`; 磁盘适配器为 `substrate_workspace_fs::DiskPaths` |
| `Workspace::roots()` | `Workspace::boundary()` (返回 `Boundary`, `Boundary::check`) |
| `workspace::{Roots, WorkspaceError}` | `substrate_workspace_domain::{Roots, WorkspaceError}`; `WorkspaceError::Unreadable` 为结构体变体 `{ reason }` |
| `fs::dir::{DirectoryEntry, EntryKind}` | `substrate_workspace_domain::{DirectoryEntry, EntryKind}` (无 serde：插件拥有自身 DTO) |
| `fs::dir::{list, create_file, create, rename, remove, read_file, read_file_bytes, write_file, write_file_bytes, copy}` | `substrate_workspace_fs::dir::…` |
| `fs::{copy_new, read_text, FsError}`, `fs::watch::{DirectoryWatcher, DEFAULT_QUIET}` | `substrate_workspace_fs::{copy_new, read_text, FsError, DirectoryWatcher, DEFAULT_QUIET}` |
| `terminal::{TerminalSize, Shell, SessionOptions, Utf8Chunker}`, `terminal::PtyError` | `substrate_terminal_domain::{TerminalSize, Shell, SessionOptions, Utf8Chunker, TerminalError}` (`Shell::new(program, label)`) |
| `terminal::PtySession` | 端口 `substrate_terminal_app::ports::{PtyOpener, Session}`; `substrate_terminal_app::spawn_utf8`; 适配器 `substrate_terminal_pty::PortablePty` |
| `terminal::{detect_shells, default_shell}` | `substrate_terminal_app::detect_shells` (port `ShellProbe`), `substrate_terminal_pty::{SystemShells, default_shell}` |
| `lsp::{Language, Languages, ServerDefinition, Notification, LspError}`, `lsp::uri` | `substrate_lsp_domain::…`; `Languages::get` 现为 `Languages::find`; `ServerDefinition::initialization_options` 为 `Option<serde_json::Value>` |
| `lsp::Client` | `substrate_lsp_app::Client`; `Client::start(launcher, &server, cwd, log, on_notification)` 接收 `&dyn ServiceLauncher` （使用 `substrate_run_process::SystemLauncher`) |
| `Languages` 来自 TOML | `substrate_lsp_toml::parse_languages` |
| `dap::{AdapterId, Adapter, AdapterDefinition, Adapters, Command, Debuggee, EvaluateContext, Event, StopReason, ChangeReason, OutputCategory, FrameId, Seq, ThreadId, VariablesReference, DapError}` | `substrate_dap_domain::…` (ID 和 `Event` 无 serde) |
| `dap::Client` | `substrate_dap_app::Client`, 通过启动 `ServiceLauncher` |
| `dap::Event` 作为 JSON | `substrate_dap_app::wire::{EventDto, decode_event}`（以及 `StopReasonDto`, `ChangeReasonDto`, `OutputCategoryDto`) |
| `Adapters` 来自 TOML | `substrate_dap_toml::parse_adapters` |
| `project::{Solution, Project, ProjectEntry, SolutionFolder, Item, Reference, Configuration, ConfigurationMapping, ConfiguredProperties, Section, ProjectStandard, ProjectError}` | `substrate_project_domain::…` (无 serde derive：格式自行将文件映射为模型) |
| `project::{SolutionFormat, ProjectFormat}` | `substrate_project_app::ports::{SolutionFormat, ProjectFormat}` |
| `project::Formats` | `substrate_project_app::Formats` |
| `ProjectStandard` 来自文件 | `substrate_project_toml::parse_standards` (`[[standard]]` 表包含 `id` 和 `detect_files`，按检测顺序); 无效文件返回 `ProjectError::InvalidStandards` |
| `project::messages`, `state::messages` | `substrate_project_domain::messages`, `substrate_state_json::messages`. 新模板： `project.INVALID_STANDARDS` （生成的 UI 和本地化目录增加此模板） |
| `state::{read_json, write_json, private_dir, StateError, APP_STATE_FILE, WORKSPACE_FILE}` | `substrate_state_json::…` |
| `run::lock` 内部辅助函数 `substrate-run-app` | `substrate_lock` |

第 9 波增加 `substrate_run_app::ports::{Service, ServiceLauncher}`，用于带 stdio 管道的长时间运行子进程；实现为 `substrate_run_process::SystemLauncher`。

## Cargo features

| Crate | 之前 | 之后 |
|---|---|---|
| `substrate-platform` | `project`, `state`, `full`, … | 已移除 |
| `substrate-host-contract` | features 转发给 `substrate-platform` | `dap`, `fs`, `git`, `lsp`, `project`, `search`, `state`, `terminal` 引入对应领域 crates (`substrate-dap-domain`, `substrate-workspace-fs`, `substrate-git-domain`, `substrate-lsp-domain`, `substrate-project-domain`, `substrate-search-domain`, `substrate-state-json`, `substrate-terminal-domain`); `full` 包含全部 |
| `tauri-plugin-substrate` | `dap`, `fs`, `git`, `lsp`, `search`, `state`, `terminal` 转发到 `substrate-platform` | 名称不变，使用以上 crates; `tauri_plugin_substrate::Workspace` 仍被重新导出 |

## 第 11 波

- CI 执行 `cargo clippy --workspace --all-targets --all-features -- -D warnings`，workspace lints 为 deny。
- `Solution::mapping(project, configuration)` 移至 `ProjectEntry::mapping(&self, configuration)`。
- LSP Client 构建 JSON-RPC 时移动 params 而非复制。此波签名未改变；后续初始化变更见 [0.5.0](releases/0.5.0.zh-CN.md)。
- DAP adapters 为扁平模块；Adapter、AdapterDefinition、AdapterId、Adapters 仍从 crate 根导出。
- `workflow::substitute` 对 map 的 hasher 泛型化；`Message::arg` 标记 #[must_use]。
- serde derive 已从 domain 移出，DTO 位于 Tauri 插件、DAP wire 和 TOML 适配器。

## 检查

`cargo llvm-cov --package substrate-platform` 已移除；CI 按 crate 测量覆盖率（见 .github/workflows/quality.yml）。
