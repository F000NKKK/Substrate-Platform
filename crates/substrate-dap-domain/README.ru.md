# substrate-dap-domain

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-dap-domain.svg)](https://crates.io/crates/substrate-dap-domain) [![docs.rs](https://docs.rs/substrate-dap-domain/badge.svg)](https://docs.rs/substrate-dap-domain)

Предметная модель адаптеров отладки: Adapters, Adapter, AdapterDefinition; идентификаторы ThreadId, FrameId, VariablesReference и Seq; команды и контексты Command, EvaluateContext, Debuggee; асинхронные события Event и ошибки DapError. Параметры и результаты — JSON. Не выполняет ввод-вывод и не использует serde derive. Работа протокола и чтение конфигурации находятся в отдельных крейтах.

**Слой и контекст:** domain · debug-adapter

## Установка

```sh
cargo add substrate-dap-domain@0.1.0
```

## Пример использования

```rust
use substrate_dap_domain::{Command, ThreadId};

assert_eq!(Command::from("stackTrace"), Command::StackTrace);
assert_eq!(Command::StepOut.to_string(), "stepOut");
assert_eq!(ThreadId(3).to_string(), "3");
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-message`](../substrate-message/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-dap-app`](../substrate-dap-app/README.ru.md), [`substrate-dap-toml`](../substrate-dap-toml/README.ru.md), [`substrate-host-contract`](../substrate-host-contract/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
