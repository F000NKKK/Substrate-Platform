# substrate-run-toml

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-run-toml.svg)](https://crates.io/crates/substrate-run-toml) [![docs.rs](https://docs.rs/substrate-run-toml/badge.svg)](https://docs.rs/substrate-run-toml)

parse_workflow читает TOML в типы workflow из substrate-run-domain; конкретный формат реализован приватными serde-зеркалами, domain не зависит от serde. Некорректный файл даёт FileError. Не исполняет workflow.

**Слой и контекст:** infra · run

## Установка

```sh
cargo add substrate-run-toml@0.1.0
```

## Пример использования

```rust
let file = substrate_run_toml::parse_workflow(
    "[workflow.ci]\nsteps = [{ run = \"cargo\", args = [\"test\"] }]",
)?;
assert!(file.workflow.contains_key("ci"));
# Ok::<(), substrate_run_toml::FileError>(())
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-run-domain`](../substrate-run-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: Нет.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
