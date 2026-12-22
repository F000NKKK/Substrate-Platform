# substrate-git-gitcli

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-git-gitcli.svg)](https://crates.io/crates/substrate-git-gitcli) [![docs.rs](https://docs.rs/substrate-git-gitcli/badge.svg)](https://docs.rs/substrate-git-gitcli)

```sh
cargo add substrate-git-gitcli@0.1.0
```

Source control through the `git` executable: the adapter of
`substrate-git-app`'s ports, and the anticorruption layer for git's porcelain
output.

**Layer and context:** infra · source-control

- For: `GitCli`, which implements every git port by running `git` with the
  user's own configuration, and the parsers that turn `status --porcelain=v2`,
  `log`, `for-each-ref` and `stash list` into domain types.
- Not for: deciding what may run at the same time; the app crate's
  `WriteLock` does.
- Not for: a git library; the executable is the point (hooks, credential
  helpers and `pull.rebase` apply as the user set them).

## Usage

```rust
use std::path::Path;

use substrate_git_app::ports::WorkingTree;
use substrate_git_gitcli::GitCli;
use substrate_workspace_domain::TextViews;

let git = GitCli::new(TextViews::default());
// `None` when the folder isn't in a repository (or git isn't installed).
let _status = git.status(Path::new("."));
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-git-app`](../substrate-git-app/README.md), [`substrate-git-domain`](../substrate-git-domain/README.md), [`substrate-message`](../substrate-message/README.md), [`substrate-process`](../substrate-process/README.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
