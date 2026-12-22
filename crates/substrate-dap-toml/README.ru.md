# substrate-dap-toml

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-dap-toml.svg)](https://crates.io/crates/substrate-dap-toml) [![docs.rs](https://docs.rs/substrate-dap-toml/badge.svg)](https://docs.rs/substrate-dap-toml)

Формат списка адаптеров отладки продукта. parse_adapters преобразует TOML в Adapters: секции [adapter.<id>] с languages, command, args, env и launch_defaults. Только этот адаптер знает структуру TOML; модель и процессы принадлежат domain/app.

**Слой и контекст:** infra · debug-adapter

## Установка

```sh
cargo add substrate-dap-toml@0.1.0
```

## Пример использования

```rust
use substrate_dap_toml::parse_adapters;

let adapters = parse_adapters(
    r#"
    [adapter.lldb]
    languages = ["rust"]
    command = "lldb-dap"
    "#,
)?;
assert_eq!(adapters.for_language("rust").map(|a| a.id.as_str()), Some("lldb"));
# Ok::<(), substrate_dap_domain::DapError>(())
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-dap-domain`](../substrate-dap-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: [`substrate-message`](../substrate-message/README.ru.md).
- Ссылаются манифесты крейтов: Нет.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
