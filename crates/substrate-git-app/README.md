# substrate-git-app

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-git-app.svg)](https://crates.io/crates/substrate-git-app) [![docs.rs](https://docs.rs/substrate-git-app/badge.svg)](https://docs.rs/substrate-git-app)

```sh
cargo add substrate-git-app@0.1.0
```

Source control's use cases: the ports a git adapter implements, and the write
operations that never run at the same time.

**Layer and context:** app · source-control

- For: the ports (`WorkingTree`, `History`, `Diffs`, `Branches`, `Stashes`,
  `Remotes`, `Settings`), the `WriteLock` and the operations that take it
  (`changes`, `branching`, `stashing`, `syncing`). A read goes straight to its
  port.
- Not for: running git; that is `substrate-git-gitcli`.
- Not for: the vocabulary (status, branches, errors); that is
  `substrate-git-domain`.

## Usage

```rust
use substrate_git_app::WriteLock;

let lock = WriteLock::new();
let held = lock.hold();
drop(held);
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-git-domain`](../substrate-git-domain/README.md), [`substrate-message`](../substrate-message/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-git-gitcli`](../substrate-git-gitcli/README.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
