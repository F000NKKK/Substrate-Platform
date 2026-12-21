# substrate-lsp-toml

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-lsp-toml.svg)](https://crates.io/crates/substrate-lsp-toml) [![docs.rs](https://docs.rs/substrate-lsp-toml/badge.svg)](https://docs.rs/substrate-lsp-toml)

parse_languages читает TOML-каталог языков продукта в Languages: [language.<id>], extensions, file_names и таблица server, в том числе объявленные client_commands. Формат конфигурации принадлежит только этому адаптеру, предметные типы и запуск серверов отделены.

**Слой и контекст:** infra · language-server

## Установка

```sh
cargo add substrate-lsp-toml@0.2.0
```

## Пример использования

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

## Связи с крейтами

Прямые зависимости рабочего пространства: [`substrate-lsp-domain`](../substrate-lsp-domain/README.ru.md).

Используется в рабочем пространстве: продуктами или внешними потребителями.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
