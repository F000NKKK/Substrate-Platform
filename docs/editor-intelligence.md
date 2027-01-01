# Editor intelligence and host integration (0.7.0)

English | [Русский](editor-intelligence.ru.md) | [简体中文](editor-intelligence.zh-CN.md)

This guide covers Substrate [0.7.0](releases/0.7.0.md). Match the UI source and native plugin versions; do not combine UI 0.1.5 with an older host.

## Connect a product

1. For a stable product, follow the [Quick Start](quick-start.md). For development, select one exact Substrate source revision and build the UI and Rust plugin from that checkout. The UI is source-only; use the local `ui` package and install its locked dependencies.
2. Enable the plugin's `lsp` and `fs` features and register `tauri_plugin_substrate::init_with(Options)`. Supply the trusted product's `Options::languages` catalog; optional workspace preparation belongs to this catalog, never to an untrusted project. Grant the appropriate plugin capabilities to the window.
3. Pass the open root, stable document IDs and unsaved buffers through `IdeHostProvider`; integrate the matching LSP host and workspace file commands. Register the docked preview and hierarchy panels if the product exposes them. The host owns the editor documents, undo history, disk changes and language server executables. See [the Tauri plugin](../tauri-plugin/README.md), [host contract](../crates/substrate-host-contract/README.md) and [language catalog](../crates/substrate-lsp-toml/README.md).
4. Your analyzer supplies semantics and supported actions. The editor does not infer a programming language's rules, manufacture unavailable actions or run arbitrary commands announced by a server. Optional actions are enabled only after capability negotiation.

## Editing capabilities

| Feature | Behavior |
|---|---|
| Navigation | Workspace symbols, definition, references, implementation, type definition, call/type hierarchy when announced; multiple targets remain selectable. |
| Editing | Completion includes snippet tab stops and companion imports; formatting (document or range), server folding and code actions use advertised support. |
| Quick Actions | Right-click and Ctrl+. open the complete standard context menu; Quick Actions is a submenu with SVG icons. Disabled or unavailable actions stay disabled. |
| Live panels | Hierarchy, references, search and document outline refresh from current document revisions. CodeLens and inlay hints are cached while scrolling unchanged text; stale responses cannot navigate or overwrite a newer revision. |
| Preview Changes | Docked, pinnable and scrollable; grouped edits, destination path, enclosing lines and line numbers. Review structural refactors and file creation before Apply; Cancel changes nothing. |

Rust and Yog Script use the same presentation. Actual analyzer support differs: the tested rust-analyzer 1.100 advertises neither type hierarchy nor range formatting; Yog's server can advertise them. A product does not fabricate the missing features.

Open Call Hierarchy or Type Hierarchy directly from a symbol’s context menu. Ctrl+K Ctrl+T opens Call Hierarchy. A single resolved root expands immediately; use the direction buttons to switch incoming/outgoing calls or base/derived types without losing the root. Double-click a symbol or call site to navigate to its source.

## Reviewed workspace edits

Ordinary F2 rename supports text edits only. A code action may additionally request **one** standard LSP `CreateFile` with plain text in an existing workspace directory, only if the matching host and renderer negotiated resource create. `Client::initialize_with_features` accepts `ClientFeatures`; the old `initialize` does not advertise resource creation. The native `file_create_workspace` command validates the workspace and canonical parent, exclusively creates the file, and never overwrites an existing path.

Overwrite, ignore-if-exists, annotations on resource operations, implicit directories, multiple creates and resource delete/rename are not supported. Versioned open buffers and closed snapshots are checked; stale or conflicting edits fail without silently applying a partial plan. File replacement is atomic per file, not a crash-atomic multi-file filesystem transaction.

Semantic preview uses the optional generic `experimental.semanticTokensPreview` capability and `workspace/semanticTokensPreview` on proposed document text, without changing the open session or writing to disk. Servers without that extension get lexical rendering and confirmed roles for exact, unique relocated text; no guessed semantic roles.

## Verify the integration

- Run workspace tests, strict Clippy, cargo-deny, UI typecheck and Vitest using [the CI commands](../CONTRIBUTING.md).
- Test actual analyzer navigation, formatting, folding and actions with the native rust-analyzer integration; do not treat a canned browser fixture as a live server.
- Review a multi-file edit, cancel it, apply it, and test conflict, stale buffer and existing destination cases. Check the same preview with the product's actual language server.
