# substrate-host-contract

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-host-contract.svg)](https://crates.io/crates/substrate-host-contract) [![docs.rs](https://docs.rs/substrate-host-contract/badge.svg)](https://docs.rs/substrate-host-contract)

Version shown is the 0.7 candidate source version. Until publication, use the matching path dependency from this checkout; the `cargo add` command is for the published version.

```sh
cargo add substrate-host-contract@0.1.4
```

The contract between Substrate's host and its UI: command lists, event names,
the message catalog, and the TypeScript module the UI imports, generated from
them.

**Layer and context:** interface · host-ui-contract

- For: the one list of host commands by domain (permissions, handler
  registration and the UI's copy all come from it) and the event names.
- Not for: what a command does; that is the plugin's job
  (`tauri-plugin-substrate`) over the core's modules.
- Not for: message templates themselves; they live in the module that says
  them and use `substrate-message`.

## Usage

```rust
use substrate_host_contract::commands::{SUBSTRATE, names};

assert!(names(SUBSTRATE).contains(&"git_status"));
```

The UI's generated copy is written by the `substrate-messages` binary:

```sh
cargo run -p substrate-host-contract --all-features --bin substrate-messages
```

## Features

Each feature (`dap`, `fs`, `git`, `lsp`, `project`, `search`, `state`,
`terminal`) adds that module's messages to the catalog; `full` turns all on and
is what the binary needs.

## 0.7.0 candidate source

The candidate's `fs` group includes `file_create_workspace` for exclusive reviewed creation. Generate the TypeScript copy and permissions together when changing command names; do not make a UI assume resource support from an older host. The LSP initialization negotiates the renderer and native host capabilities.

## Depends on / used by

- Direct workspace dependencies: [`substrate-dap-domain`](../substrate-dap-domain/README.md) (optional), [`substrate-git-domain`](../substrate-git-domain/README.md) (optional), [`substrate-lsp-domain`](../substrate-lsp-domain/README.md) (optional), [`substrate-search-domain`](../substrate-search-domain/README.md) (optional), [`substrate-terminal-domain`](../substrate-terminal-domain/README.md) (optional), [`substrate-workspace-fs`](../substrate-workspace-fs/README.md) (optional), [`substrate-message`](../substrate-message/README.md), [`substrate-process`](../substrate-process/README.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.md), [`substrate-project-domain`](../substrate-project-domain/README.md) (optional), [`substrate-state-json`](../substrate-state-json/README.md) (optional).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
