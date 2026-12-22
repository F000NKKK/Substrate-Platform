<div align="center">

<a id="top"></a>

# 🧱 Substrate Platform

### A brand-neutral core for building IDE-style desktop tools

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Commercial license](https://img.shields.io/badge/commercial-available-blueviolet.svg)](COMMERCIAL-LICENSE.md)
[![Rust 1.100](https://img.shields.io/badge/Rust-1.100-orange.svg)](rust-toolchain.toml)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![CodeMirror 6](https://img.shields.io/badge/CodeMirror-6-D30707.svg)](https://codemirror.net/)

🇺🇸 **English** | 🇷🇺 [Русский](README.ru.md) | 🇨🇳 [简体中文](README.zh-CN.md)

[Overview](#-overview) • [Rust Crate](#-rust-crate) • [UI Package](#-ui-package) • [Getting Started](#-getting-started) • [Development](#-development) • [License](#-license)

</div>

---

## 📖 Overview

**Substrate Platform** is the shared foundation for desktop tools that look
and work like an IDE. It knows nothing about any particular product: think of
how the IntelliJ Platform relates to IntelliJ IDEA, PyCharm or Rider. One
core, many products on top.

It comes in two halves:

| Half | Where | What it gives you |
|---|---|---|
| 🦀 **Rust crates** `substrate-*` | [`crates/`](crates) | Process and workflow runner, log sink, PTY terminals, file system helpers, project/solution model, language servers, debug adapters, Source Control, search. No UI code. |
| ⚛️ **UI package** `substrate-platform-ui` | [`ui/`](ui) | Docking shell, editors, widgets, dialogs, settings, theme and i18n for React. Owns no backend. |

The product brings its own domain logic: its file formats, project
standards, workflow templates and commands. Substrate only provides the
parts every IDE needs anyway.

[Yog-IDLE](https://github.com/F000NKKK/Yog-IDLE) is the first product built
on it (a Tauri app using both halves).

<p align="center"><img src="docs/images/shell.png" alt="Yog IDLE: split visual designer and XML editor, Project Explorer, docked tool windows and status bar" width="900"></p>

```mermaid
flowchart LR
    subgraph product["Your product"]
        ui["React UI<br/>domain editors, panels"]
        be["Backend commands<br/>(e.g. Tauri)"]
    end
    subgraph sp["Substrate Platform"]
        spui["substrate-platform-ui<br/>shell · editors · widgets"]
        sprs["substrate-* crates<br/>terminal · fs · project · state"]
    end
    ui --> spui
    be --> sprs
    ui <-- "invoke / events" --> be
```

## 🦀 Rust Crate

The Rust side is a set of crates under [`crates/`](crates), one group per context and layer (domain, app, adapter; the current project policy is in [`CraftBook.toml`](CraftBook.toml), and the context vocabulary is in [`docs/context-map.md`](docs/context-map.md)). There is no facade crate: a product depends on the crates it uses, and the Tauri plugin `tauri-plugin-substrate` ([`tauri-plugin/`](tauri-plugin)) wires them to commands behind Cargo features (`dap`, `fs`, `git`, `lsp`, `search`, `state`, `terminal`). `lsp`'s languages and `dap`'s adapters are the product's, passed in `Options::languages` and `Options::adapters`.

| Context | Crates | What it does |
|---|---|---|
| shared kernel | [`substrate-message`](crates/substrate-message), [`substrate-lock`](crates/substrate-lock), [`substrate-framing`](crates/substrate-framing) | `Message` (user-facing text as templates the UI translates) and the `messages!` macro; `Locked`/`ReadWrite` (locks that outlive a panic); Content-Length framing. |
| workspace | `substrate-workspace-domain`, `-app`, `-fs` | The folders the user opened (paths outside them are refused), listing, changing and watching them, and a product's binary formats read as text (`TextViews`). `PathResolver` is the port. |
| run | `substrate-run-domain`, `-app`, `-process`, `-toml` | Tasks streamed line by line into a `LogSink`, workflows of them (steps in order, nested workflows, `${var}`), `ProcessLauncher` and `ServiceLauncher` ports, `SystemLauncher` (kills whole process trees; the only `unsafe`). |
| installer | `substrate-installer-domain`, `-app`, `-http`, `-data`, `-process`, `-archive`, `-fs` | The engine of an installer like Visual Studio Installer: the catalog of products, workloads and components, typed sources and releases, selections and plans, compatibility, listing, planning and applying through ports (`ReleaseSource`, `Downloader`, `Unpacker`, `InstalledStore`, `ToolRunner`, …). HTTP, archive, file-system, process and Substrate Data adapters are implemented. See [`docs/installer.md`](docs/installer.md). |
| process | [`substrate-process`](crates/substrate-process) | Starting programs with the system's own environment, opening links and files. |
| terminal | `substrate-terminal-domain`, `-app`, `-pty` | A real pseudo-terminal behind the `PtyOpener` port, `Utf8Chunker`, the installed shells. |
| language-server | `substrate-lsp-domain`, `-app`, `-toml` | The product's languages and their servers over the Language Server Protocol (`Client`, started through `ServiceLauncher`). |
| debug-adapter | `substrate-dap-domain`, `-app`, `-toml` | The product's debug adapters over the Debug Adapter Protocol. |
| project-model | `substrate-project-domain`, `-app`, `-toml` | `Solution` and `Project`, no format of its own: the product implements `SolutionFormat`/`ProjectFormat` and registers them in `Formats`; `ProjectStandard` tells a project's kind. |
| ide-state | [`substrate-state-json`](crates/substrate-state-json) | A project's and the app's JSON state: reading never fails, writing is atomic. |
| source-control | `substrate-git-domain`, `-app`, `-gitcli` | Status, staging, commits, branches, remotes, stashes and diffs through the `git` executable. |
| search | `substrate-search-domain`, `-app`, `-ignore` | Find and Replace in Files over a `.gitignore`-aware walk. |
| host-ui-contract | [`substrate-host-contract`](crates/substrate-host-contract), [`tauri-plugin/`](tauri-plugin) | The command and event catalog the UI is generated from (`cargo run -p substrate-host-contract --all-features --bin substrate-messages`) and the Tauri plugin. |

Moving from the former `substrate-platform` crate: [docs/migration-waves-9-11.md](docs/migration-waves-9-11.md).

The UI's `ui/src/inspector` is a product-neutral data inspector: `DataInspector` shows a value (Substrate Data's JSON form) and the `ShapeDoc` that describes it (`{ root, defs }`, as `substrate_data::json` writes it) as a property tree — structs, lists, maps, optionals, plain and tagged enums, scalars with their types. Props: `shape` (the `ShapeDoc` JSON, parsed with typed `InspectorError`s, or a `ShapeDescription`), `value`, `readOnly` (default `true`), `onEdit(path, value)` (only called when editable: bool, integer, float, string and enum variant, validated against the shape), `diagnostics` (`{ path, message }`, shown on rows and their ancestors) and `rootName`. The pure model (`parseShapeDescription`, `buildRows`) is exported too; the host decides what an edit does.

Which paths a host may touch is deliberately left to the host, one layer up.

### Run a task

```rust
use substrate_run_app::{LogSink, spawn};
use substrate_run_domain::Task;
use substrate_run_process::SystemLauncher;

let sink = LogSink::new();
sink.on_push(|line| println!("{:?} {}", line.level, line.text));

let task = Task::new("cargo").arg("build").cwd("/path/to/project");
let handle = spawn(&SystemLauncher, &task, sink)?;
let exit = handle.wait();
println!("success: {}, code: {:?}", exit.success, exit.code);
```

### Run a workflow

```toml
# workflow.toml
[workflow.build]
description = "Build in release mode"
steps = [{ run = "cargo", args = ["build", "--release"] }]

[workflow.ci]
steps = [
    { run = "cargo", args = ["fmt", "--check"] },
    { workflow = "build" },
    { run = "cargo", args = ["test"], env = { RUST_LOG = "${log}" } },
]
```

```rust
use std::collections::HashMap;
use std::sync::Arc;
use substrate_run_app::LogSink;
use substrate_run_app::workflow::{Request, run};
use substrate_run_process::SystemLauncher;
use substrate_run_toml::parse_workflow;

let file = parse_workflow(&std::fs::read_to_string("workflow.toml")?)?;
let vars = HashMap::from([("log".to_string(), "debug".to_string())]);
let request = Request { file, name: "ci".to_string(), vars, cwd: ".".into() };
let result = run(Arc::new(SystemLauncher), request, LogSink::new()).wait();
assert!(result.is_success());
```

## ⚛️ UI Package

Source only: `main` and `types` point at `src/index.tsx`, and the host's
bundler compiles it. Peer dependency: React 19.

### 🪟 Docking shell
`PlatformShell` with its own dock engine (no third-party docking library):
a tabbed center dock, left/right/bottom tool windows that auto-hide or pin,
drag and drop between edges and the center, floating panels, per-panel
sizes, and a menu bar and status bar slot. With `persistKey` the layout is
saved through the `StateStore` (`localStorage` by default, or the host's own
store, e.g. one file per project). `useShell()` lets any panel show, hide or
activate others.

```tsx
import { PlatformShell, ThemeProvider, StatusBar } from "substrate-platform-ui";

<ThemeProvider>
  <PlatformShell
    main={{ id: "editor", title: "Editor", component: EditorArea }}
    toolWindows={{
      left: [{ id: "files", title: "Files", component: FilesPanel }],
      bottom: [{ id: "output", title: "Output", component: OutputArea }],
    }}
    defaultPinned={{ left: "files" }}
    persistKey="my-app"
    statusBar={<StatusBar /* ... */ />}
  />
</ThemeProvider>
```

### ✍️ Editors
- `resolveEditor(filename)` picks an editor by extension: CodeMirror 6 text
  and code editors (breakpoint gutter, per-language highlighting), Markdown
  with preview (GFM, KaTeX, Mermaid), a `.properties` grid and an image viewer
- Shared language intelligence over LSP: semantic tokens, completion, hover documentation, signature help, definition and references, document highlights, diagnostics, CodeLens, inlay hints and document symbols. The shared `DocumentSymbolOutline` accepts the active editor path and displays the server's hierarchical or flat symbols; activation navigates to the exact selection range. A source-backed signature is displayed once, with the exact selected name emphasized; opaque server details remain separate. The outline follows the innermost visible declaration at the editor caret without refetching symbols or opening collapsed branches. During edits the last tree stays visible, marked as updating, but stale locations cannot be activated. The filter searches names and signatures locally, highlights literal matches, retains ancestor context, and restores the original branch expansion on clear. LSP editors highlight server-confirmed symbol occurrences for a caret or an exact selected identifier, not unrelated literal matches. Products declare their own language servers and supported client commands.
- Browser regression for the document outline: run `npm run test:document-outline` in `ui` after `npm ci`, with Playwright resolvable via `NODE_PATH` and Chromium installed. Set `OUTLINE_SHOTS` to an output directory to save both viewport screenshots. The fixture supplies explicit LSP responses; it does not launch a language server.
- The explicit label token and completion category preserve jump-target identities independently of equally named values.
- Type parameters and macros have independent, configurable theme roles and completion icons, shared between editor and hover/completion documentation. The server legend supplies token identities, and explicit completion metadata preserves roles absent from LSP CompletionItemKind.
- F2 or Ctrl+R, Ctrl+R starts a language-server rename in the editor: preview affected text ranges, review the changes, and apply or cancel. Open writable buffers retain their unsaved state; closed project files are rechecked through temporary LSP snapshots and updated using guarded batch replacement. File create/delete/rename operations are refused rather than partially applied. File-tree rename is a separate opt-in action (F2 or a slow second label click). A product may register the dockable Rename Preview tool window and RenameHost; it reuses the same plan and supports grouped changes, side-by-side diff in wide panes, pinning and navigation, without a portal.
- `DiffEditor` for side-by-side diffs
- Source Control windows (`GitHost`) and Find and Replace in Files (`FindHost`,
  `FindInFilesWindow`, `FindResultsPanel`) over the plugin's `git` and `search`
- `WorkspaceProvider`: the open folders, and what happens when the window closes

### 🧩 Widgets
| Group | Widgets |
|---|---|
| Chrome | `MenuBar`, `Toolbar`, `RunBar`, `StatusBar`, `Tab`, `WindowControls`, `FloatingWindow`, `SplitPane` |
| Data | `Tree`, `FileTree` + `useDirectoryTree`, `DataGrid`, `PropertyGrid`, `ComponentList`, form fields (`FormPage`, `CommitTextField`, `SelectField`...) |
| Output | `OutputPanel`, `TerminalPanel` (xterm.js on a real PTY), `SearchResults`, `HighlightedText`, `SymbolIcon` |
| Interaction | `Dialog` (`showDialog`, `confirmDialog`, `promptDialog`), `notify`, `QuickPick`, `SearchField`, `ContextMenu` |
| Design | `DesignSurface` (selection, move/resize adorners), `ColorWheel`, `Swatch`, color fields |
| Basics | `Button`, `IconButton`, `Label`, `TextField` |

### 🎨 Infrastructure
- Design tokens as `--sp-*` CSS variables, `ThemeProvider` with accent color
  and editor color schemes, an icon registry, color utilities
- `StateStore` for UI state that survives restarts, selection and keyboard
  shortcut helpers, drag-and-drop helpers, an outline model
- Diagnostics (problems placed in a document), file types, undo history
- i18n with English, Russian and Simplified Chinese built in
- `SettingsWindow` and `ColorPickerWindow`, with ready Appearance, Editor and
  International settings pages

Backend calls are passed in as callbacks or as configurable Tauri command
and event names with defaults, so the package never assumes a backend of
its own.

## 🚀 Getting Started

Rust crates are distributed through [crates.io](https://crates.io/); select only the crates you need. The UI package is private source code, not an npm registry dependency.

```toml
# Cargo.toml
[dependencies]
substrate-run-app = "0.1.0"
substrate-workspace-fs = "0.1.1"
```

Clone Substrate beside your application and install its UI dependencies:

```sh
git clone --branch v0.6.0 https://github.com/F000NKKK/Substrate-Platform.git
npm ci --prefix Substrate-Platform/ui
```

```jsonc
// package.json
"dependencies": {
  "substrate-platform-ui": "file:../Substrate-Platform/ui"
}
```

For a runnable Rust example and UI setup, see [Quick Start](docs/quick-start.md).
The latest published release is [0.6.0](docs/releases/0.6.0.md).

## 0.7.0 candidate

The released `v0.6.0` and crates.io crates are unchanged. Current `master` adds a unified editor context menu (right-click and Ctrl+.), server-provided Quick Actions with SVG category icons, formatting, folding and hierarchy when advertised, stable CodeLens/inlay hints during scrolling, and a docked structural-edit preview with full surrounding lines. Creating one new text file is supported only through a negotiated host capability; ordinary rename still refuses resource operations. See [Editor intelligence and host integration](docs/editor-intelligence.md) for precise support and limits.

See [0.7.0 candidate release notes](docs/releases/0.7.0.md) and [dependency audit](docs/dependency-audit.md).

## 🛠️ Development

```sh
cargo fmt --all --check
cargo build --workspace --all-features
cargo test --workspace --all-features
cargo clippy --workspace --all-targets --all-features -- -D warnings
npm --prefix ui ci
npm --prefix ui run typecheck
npm --prefix ui test
```

The toolchain is pinned to Rust 1.100 in `rust-toolchain.toml`.

Contribution rule: everything here must stay generic. A feature that only
makes sense for one product belongs in that product.

## 📄 License

Dual-licensed: **AGPL-3.0-only** ([LICENSE](LICENSE)), free for any use that
complies with the AGPL, or a **Commercial License** for closed-source use,
free below $1,000/month net profit with a sliding royalty above that. See
[COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md).

---

<div align="center">

**[⬆ Back to Top](#top)**

</div>
