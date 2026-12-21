# substrate-lsp-toml

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-lsp-toml.svg)](https://crates.io/crates/substrate-lsp-toml) [![docs.rs](https://docs.rs/substrate-lsp-toml/badge.svg)](https://docs.rs/substrate-lsp-toml)

parse_languages 将产品的 TOML 语言目录转换为 Languages：[language.<id>]、extensions、file_names 和 server 表，包括声明的 client_commands。配置格式只属于此适配器，领域类型和服务器运行逻辑分离。

**层与上下文:** infra · language-server

## 安装

```sh
cargo add substrate-lsp-toml@0.2.0
```

## 使用示例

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

```toml
[language.example]
extensions = ["ex"]
[language.example.server]
command = "example-lsp"
client_commands = [{ name = "example.showReferences", action = "show_references" }]
```

## Crate 依赖关系

直接工作区依赖：[`substrate-lsp-domain`](../substrate-lsp-domain/README.zh-CN.md).

工作区内使用方：产品或外部使用方.

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
