# substrate-run-app

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-run-app.svg)](https://crates.io/crates/substrate-run-app) [![docs.rs](https://docs.rs/substrate-run-app/badge.svg)](https://docs.rs/substrate-run-app)

Сценарии исполнения: spawn передаёт вывод Task построчно в LogSink; workflow::run выполняет шаги по очереди, останавливается на ошибке и поддерживает отмену. TaskHandle и workflow::Handle опрашивают, ждут и отменяют запуск. Порт ProcessLauncher подменяется в тестах; реальные процессы и TOML вынесены в отдельные крейты.

**Слой и контекст:** app · run

## Установка

```sh
cargo add substrate-run-app@0.1.0
```

## Пример использования

```rust
use substrate_run_app::LogSink;
use substrate_run_domain::Level;

let sink = LogSink::new();
sink.push(Level::Info, "hello");
assert_eq!(sink.drain().len(), 1);
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-run-domain`](../substrate-run-domain/README.ru.md), [`substrate-lock`](../substrate-lock/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-dap-app`](../substrate-dap-app/README.ru.md), [`substrate-lsp-app`](../substrate-lsp-app/README.ru.md), [`substrate-run-process`](../substrate-run-process/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
