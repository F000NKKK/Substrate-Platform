# substrate-search-domain

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-search-domain.svg)](https://crates.io/crates/substrate-search-domain) [![docs.rs](https://docs.rs/substrate-search-domain/badge.svg)](https://docs.rs/substrate-search-domain)

```sh
cargo add substrate-search-domain@0.1.1
```

Find and Replace in Files' vocabulary: the query, its matcher and file mask,
line hits, the project layout and why a search fails.

**Layer and context:** domain · search

- For: `SearchQuery` (case, word and syntax are enums, not flags), `Matcher`,
  `FileMask`, `LineHit`, `Layout`, `Scope`, the result types and `SearchError`
  with the words the user reads.
- Not for: walking or reading files; `substrate-search-ignore` does, behind the
  ports of `substrate-search-app`.
- Depends on the regex and glob engines: pure computation, no I/O.

## Usage

```rust
use substrate_search_domain::pattern::Matcher;
use substrate_search_domain::query::SearchQuery;

let query = SearchQuery { pattern: "needle".into(), ..SearchQuery::default() };
let matcher = Matcher::new(&query).expect("a valid pattern");
assert_eq!(matcher.find_all("a Needle here", 10), [(2, 8)]);
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-message`](../substrate-message/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-host-contract`](../substrate-host-contract/README.md), [`substrate-search-app`](../substrate-search-app/README.md), [`substrate-search-ignore`](../substrate-search-ignore/README.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
