# substrate-workspace-domain

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-workspace-domain.svg)](https://crates.io/crates/substrate-workspace-domain) [![docs.rs](https://docs.rs/substrate-workspace-domain/badge.svg)](https://docs.rs/substrate-workspace-domain)

```sh
cargo add substrate-workspace-domain@0.1.0
```

The workspace's vocabulary: the folders the user opened (`Roots`), why a path
is not in them (`WorkspaceError`), a folder's entries (`DirectoryEntry`,
`EntryKind`) and how a product's own file kinds are read as text (`TextView`,
`TextViews`). No I/O, no serde.

**Layer and context:** domain · workspace

- For: what every context that reads files shares: the containment rule and the
  text views.
- Not for: resolving paths (`substrate-workspace-app`) or touching the file
  system (`substrate-workspace-fs`).

## Usage

```rust
use std::path::Path;

use substrate_workspace_domain::Roots;

let mut roots = Roots::default();
roots.admit(Path::new("/work/app"));
assert!(roots.covers(Path::new("/work/app/src/main.rs")));
assert!(!roots.covers(Path::new("/work/other")));
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-message`](../substrate-message/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-host-contract`](../substrate-host-contract/README.md), [`substrate-git-gitcli`](../substrate-git-gitcli/README.md), [`substrate-search-ignore`](../substrate-search-ignore/README.md), [`substrate-workspace-fs`](../substrate-workspace-fs/README.md), [`substrate-workspace-app`](../substrate-workspace-app/README.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
