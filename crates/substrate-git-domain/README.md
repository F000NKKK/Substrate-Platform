# substrate-git-domain

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-git-domain.svg)](https://crates.io/crates/substrate-git-domain) [![docs.rs](https://docs.rs/substrate-git-domain/badge.svg)](https://docs.rs/substrate-git-domain)

```sh
cargo add substrate-git-domain@0.1.0
```

Source control's vocabulary: repository status, changes, branches, commits,
stashes, diffs, and why a git operation fails.

**Layer and context:** domain · source-control

- For: the types an IDE's Git windows show and the typed `GitError`, with the
  words the user reads for each failure (`messages`).
- Not for: running git. The ports are in `substrate-git-app`, the `git`
  executable behind them in `substrate-git-gitcli`.
- Not for: the wire shapes the UI reads; the Tauri plugin maps these types to
  its own DTOs.

## Usage

```rust
use substrate_git_domain::remotes::clone_directory_name;

assert_eq!(
    clone_directory_name("https://github.com/owner/Some-App.git"),
    "Some-App"
);
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-message`](../substrate-message/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-git-app`](../substrate-git-app/README.md), [`substrate-host-contract`](../substrate-host-contract/README.md), [`substrate-git-gitcli`](../substrate-git-gitcli/README.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
