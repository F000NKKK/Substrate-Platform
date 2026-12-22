# substrate-installer-data

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-installer-data.svg)](https://crates.io/crates/substrate-installer-data) [![docs.rs](https://docs.rs/substrate-installer-data/badge.svg)](https://docs.rs/substrate-installer-data)

Файлы установщика используют Substrate Data. parse_catalog читает текстовый каталог с комментариями, ключами без кавычек, тегированными типами источников; newer_revision проверяет номер ревизии; parse_needs читает требования совместимости. BinaryInstalledStore сохраняет записи типа, ID, версии и пути в версионированном бинарном файле с атомарной заменой: отсутствующий файл даёт пустой набор, повреждённый или старого формата — пустой набор с StoreWarning. Problem содержит строку, столбец, путь и код Substrate Data для ошибок текста.

**Слой и контекст:** infra · installer

## Установка

```sh
cargo add substrate-installer-data@0.1.2
```

## Пример использования

```rust
use substrate_installer_data::{CatalogFileError, parse_catalog, parse_needs};

let catalog = parse_catalog(
    r#"{
        revision: 3,
        manifest: "release.data",
        groups: [{ id: "build", name: "Build tools" }],
        components: [{
            id: "rust.toolchain",     // comments are fine
            name: "Rust toolchain",
            description: "rustc and cargo.",
            group: "build",
            source: { kind: "rustup", toolchain: "1.100" },
        }],
    }"#,
)?;
assert_eq!(catalog.revision(), 3);
assert_eq!(catalog.components().len(), 1);

let bad = parse_catalog("{ groups: [{ id: \"Build\", name: \"B\" }] }").unwrap_err();
assert!(matches!(&bad, CatalogFileError::Invalid { problems } if problems[0].location.map(|at| at.line) == Some(1)));

let needs = parse_needs(r#"{ requires: { "yog.cli": ">=0.47.0" } }"#)?;
assert_eq!(needs.requires.len(), 1);
# Ok::<(), Box<dyn std::error::Error>>(())
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-installer-app`](../substrate-installer-app/README.ru.md), [`substrate-installer-domain`](../substrate-installer-domain/README.ru.md), [`substrate-lock`](../substrate-lock/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: Нет.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
