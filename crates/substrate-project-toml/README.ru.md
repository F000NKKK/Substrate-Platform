# substrate-project-toml

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-project-toml.svg)](https://crates.io/crates/substrate-project-toml) [![docs.rs](https://docs.rs/substrate-project-toml/badge.svg)](https://docs.rs/substrate-project-toml)

parse_standards загружает ProjectStandard из TOML в исходном порядке: [[standard]], id и detect_files. Этот крейт определяет исключительно формат каталога, не модель проекта и не форматы его файлов.

**Слой и контекст:** infra · project-model

## Установка

```sh
cargo add substrate-project-toml@0.1.0
```

## Пример использования

```rust
use substrate_project_toml::parse_standards;

let standards = parse_standards(
    r#"
    [[standard]]
    id = "rust"
    detect_files = ["Cargo.toml"]
    "#,
)?;
assert_eq!(standards[0].id, "rust");
# Ok::<(), substrate_project_domain::ProjectError>(())
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-project-domain`](../substrate-project-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: [`substrate-message`](../substrate-message/README.ru.md).
- Ссылаются манифесты крейтов: Нет.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
