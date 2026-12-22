# substrate-search-ignore

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-search-ignore.svg)](https://crates.io/crates/substrate-search-ignore) [![docs.rs](https://docs.rs/substrate-search-ignore/badge.svg)](https://docs.rs/substrate-search-ignore)

```sh
cargo add substrate-search-ignore@0.1.1
```

Find and Replace in Files over the file system: a `.gitignore`-aware walk of a
project, and text read and written through the product's text views.

**Layer and context:** infra · search

- For: `IgnoreWalker` (implements `FileWalker` with the `ignore` crate) and
  `DiskDocuments` (implements `DocumentSource`: size and binary checks, the
  product's text views).
- Not for: matching; the query, matcher and use cases are
  `substrate-search-domain` and `substrate-search-app`.

## Usage

```rust
use substrate_workspace_domain::TextViews;
use substrate_search_ignore::{DiskDocuments, IgnoreWalker};

let (_walker, _documents) = (IgnoreWalker, DiskDocuments::new(TextViews::default()));
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-workspace-domain`](../substrate-workspace-domain/README.md), [`substrate-search-app`](../substrate-search-app/README.md), [`substrate-search-domain`](../substrate-search-domain/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: [`substrate-message`](../substrate-message/README.md).
- Referenced by workspace manifests: [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
