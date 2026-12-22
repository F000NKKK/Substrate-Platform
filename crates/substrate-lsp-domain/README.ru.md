# substrate-lsp-domain

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-lsp-domain.svg)](https://crates.io/crates/substrate-lsp-domain) [![docs.rs](https://docs.rs/substrate-lsp-domain/badge.svg)](https://docs.rs/substrate-lsp-domain)

Модель языков и серверов (Languages, Language, ServerDefinition), уведомления, file:// URI и LspError. Параметры и результаты остаются JSON без I/O и serde derive. Сервер может объявить явное соответствие имён клиентских команд поддерживаемым ClientAction; редактор не выполняет произвольную команду. Протокол и TOML находятся в app и toml.

**Слой и контекст:** domain · language-server

## Установка

```sh
cargo add substrate-lsp-domain@0.3.0
```

## Пример использования

```rust
use std::path::Path;

use substrate_lsp_domain::{Language, Languages, ServerDefinition};

let languages = Languages::new(vec![Language {
    id: "rust".into(),
    extensions: vec!["rs".into()],
    file_names: Vec::new(),
    server: Some(ServerDefinition::new("rust-analyzer")),
}]);
assert_eq!(languages.for_path(Path::new("src/main.rs")).map(|l| l.id.as_str()), Some("rust"));
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-message`](../substrate-message/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-host-contract`](../substrate-host-contract/README.ru.md), [`substrate-lsp-app`](../substrate-lsp-app/README.ru.md), [`substrate-lsp-toml`](../substrate-lsp-toml/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
