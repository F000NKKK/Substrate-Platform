# substrate-search-app

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-search-app.svg)](https://crates.io/crates/substrate-search-app) [![docs.rs](https://docs.rs/substrate-search-app/badge.svg)](https://docs.rs/substrate-search-app)

```sh
cargo add substrate-search-app@0.1.0
```

Find and Replace in Files' use cases: search and replace over a project or
open documents, and the ports for walking and reading files.

**Layer and context:** app · search

- For: `find`, `replace` and `files_containing`, which plan the files (open
  documents' buffers stand in for their files), match them and report file by
  file; the ports `FileWalker` and `DocumentSource`.
- Not for: the walk or the reading itself; that is `substrate-search-ignore`.
- Not for: the query and its matcher; they are `substrate-search-domain`.

## Usage

```rust
use substrate_search_app::DEFAULT_MAX_LINES;

assert!(DEFAULT_MAX_LINES > 0);
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-message`](../substrate-message/README.md), [`substrate-search-domain`](../substrate-search-domain/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-search-ignore`](../substrate-search-ignore/README.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
