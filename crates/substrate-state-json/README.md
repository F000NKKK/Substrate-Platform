# substrate-state-json

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-state-json.svg)](https://crates.io/crates/substrate-state-json) [![docs.rs](https://docs.rs/substrate-state-json/badge.svg)](https://docs.rs/substrate-state-json)

```sh
cargo add substrate-state-json@0.1.0
```

What an IDE remembers between runs, as JSON files: `read_json` (never fails: a
missing or corrupt file is an empty object), `write_json` (atomic: a sibling file
renamed over the real one), `private_dir` (a product's machine-local folder in a
project, kept out of version control from inside) and the names of the files
(`WORKSPACE_FILE`, `APP_STATE_FILE`).

**Layer and context:** infra · ide-state

- For: persisting small JSON objects to disk.
- Not for: deciding what to remember: that is the product's.

## Usage

```rust
use substrate_state_json::{read_json, write_json};

let file = std::env::temp_dir().join(format!("state-json-doc-{}.json", std::process::id()));
write_json(&file, &serde_json::json!({ "open": ["a.rs"] }))?;
assert_eq!(read_json(&file)["open"][0], "a.rs");
std::fs::remove_file(&file)?;
# Ok::<(), Box<dyn std::error::Error>>(())
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-message`](../substrate-message/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-host-contract`](../substrate-host-contract/README.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
