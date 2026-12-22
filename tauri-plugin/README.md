# tauri-plugin-substrate

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/tauri-plugin-substrate.svg)](https://crates.io/crates/tauri-plugin-substrate) [![docs.rs](https://docs.rs/tauri-plugin-substrate/badge.svg)](https://docs.rs/tauri-plugin-substrate)

Version shown is the 0.7 candidate source version. Until publication, use the matching path dependency from this checkout; the `cargo add` command is for the published version.

```sh
cargo add tauri-plugin-substrate@0.5.0
```

Substrate Platform's host side as a Tauri plugin: the workspace boundary,
opening links, Source Control, terminals, language servers and debug adapters
as the commands Substrate's UI calls, the same in every product.

**Layer and context:** interface · host-ui-contract

- For: the composition root. It builds the owned state (workspace, text views,
  write lock, registries), registers the commands and turns each module's
  typed error into a `Message` on the way out.
- Not for: what the commands do. That is the context crates (`substrate-*-app` and
  their adapters); this crate only calls them from Tauri's thread model.
- Not for: command and event names or permissions' source of truth; they live
  in `substrate-host-contract`.

## Usage

```rust
let builder = tauri::Builder::default().plugin(tauri_plugin_substrate::init());
# let _ = builder;
```

Grant `substrate:default` in the app's capabilities. `init_with(Options)` takes
what is the product's: its languages, its debug adapters, its text views.

## Features

`dap`, `fs`, `git`, `lsp`, `search`, `state`, `terminal`: each turns on the
core's module of that name and its commands.

## 0.7.0 candidate source

For the 0.7 candidate, enable both `lsp` and `fs` when reviewed code actions may create a file. The native command `file_create_workspace` checks the workspace boundary and canonical parent and exclusively creates one file. The frontend and plugin negotiate this support, so mixed source/released versions must not claim it. See [integration guide](../docs/editor-intelligence.md).

## Depends on / used by

- Direct workspace dependencies: [`substrate-dap-app`](../crates/substrate-dap-app/README.md) (optional), [`substrate-dap-domain`](../crates/substrate-dap-domain/README.md) (optional), [`substrate-git-app`](../crates/substrate-git-app/README.md) (optional), [`substrate-git-domain`](../crates/substrate-git-domain/README.md) (optional), [`substrate-git-gitcli`](../crates/substrate-git-gitcli/README.md) (optional), [`substrate-lsp-app`](../crates/substrate-lsp-app/README.md) (optional), [`substrate-lsp-domain`](../crates/substrate-lsp-domain/README.md) (optional), [`substrate-search-app`](../crates/substrate-search-app/README.md) (optional), [`substrate-search-domain`](../crates/substrate-search-domain/README.md) (optional), [`substrate-search-ignore`](../crates/substrate-search-ignore/README.md) (optional), [`substrate-terminal-app`](../crates/substrate-terminal-app/README.md) (optional), [`substrate-terminal-domain`](../crates/substrate-terminal-domain/README.md) (optional), [`substrate-terminal-pty`](../crates/substrate-terminal-pty/README.md) (optional), [`substrate-host-contract`](../crates/substrate-host-contract/README.md), [`substrate-lock`](../crates/substrate-lock/README.md), [`substrate-message`](../crates/substrate-message/README.md), [`substrate-process`](../crates/substrate-process/README.md), [`substrate-run-app`](../crates/substrate-run-app/README.md) (optional), [`substrate-run-domain`](../crates/substrate-run-domain/README.md) (optional), [`substrate-run-process`](../crates/substrate-run-process/README.md) (optional), [`substrate-workspace-app`](../crates/substrate-workspace-app/README.md), [`substrate-workspace-domain`](../crates/substrate-workspace-domain/README.md), [`substrate-workspace-fs`](../crates/substrate-workspace-fs/README.md), [`substrate-state-json`](../crates/substrate-state-json/README.md) (optional).
- Build-time workspace dependencies: [`substrate-host-contract`](../crates/substrate-host-contract/README.md).
- Development and test dependencies: None.
- Referenced by workspace manifests: None.

## License

AGPL-3.0-only; see [LICENSE](../LICENSE).
