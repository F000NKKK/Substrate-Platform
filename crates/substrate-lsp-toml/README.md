# substrate-lsp-toml

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-lsp-toml.svg)](https://crates.io/crates/substrate-lsp-toml) [![docs.rs](https://docs.rs/substrate-lsp-toml/badge.svg)](https://docs.rs/substrate-lsp-toml)

```sh
cargo add substrate-lsp-toml@0.2.0
```

Reads a product's list of languages and their language servers from TOML
(`parse_languages`) into `substrate-lsp-domain`'s `Languages`. The TOML shape
(`[language.<id>]` with `extensions`, `file_names` and a `server` table) lives
here and nowhere else.

**Layer and context:** infra · language-server

- For: the file format of the product's language list.
- Not for: the languages' vocabulary (`substrate-lsp-domain`) or running the
  servers (`substrate-lsp-app`).

## Usage

```rust
use substrate_lsp_toml::parse_languages;

let languages = parse_languages(
    r#"
    [language.rust]
    extensions = ["rs"]
    server = { command = "rust-analyzer" }
    "#,
)?;
assert!(languages.find("rust").is_some());
# Ok::<(), substrate_lsp_domain::LspError>(())
```

## Editor actions

The product may opt into server-specific client-command names without
adding language-specific code to the editor. The action value is a
language-neutral, validated member of `ClientAction`:

```toml
[language.example]
extensions = ["ex"]
[language.example.server]
command = "example-lsp"
client_commands = [{ name = "example.showReferences", action = "show_references" }]
```

The client advertises the name during initialization; the renderer accepts
only the mapped reference action with a valid document target and locations.
Unknown action values are rejected when the catalog is parsed.

## Depends on / used by

Depends on [`substrate-lsp-domain`](../substrate-lsp-domain/README.md). Used by
products, which hand the parsed `Languages` to `tauri-plugin-substrate`.

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
