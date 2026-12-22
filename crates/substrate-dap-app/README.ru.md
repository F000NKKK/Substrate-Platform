# substrate-dap-app

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-dap-app.svg)](https://crates.io/crates/substrate-dap-app) [![docs.rs](https://docs.rs/substrate-dap-app/badge.svg)](https://docs.rs/substrate-dap-app)

Действующий клиент Debug Adapter Protocol: сопоставляет запросы и ответы по номеру последовательности, декодирует события, отклоняет входящие запросы адаптера и завершает сеанс через disconnect. Модуль wire содержит общий для протокола и UI формат EventDto/decode_event. Параметры и результаты остаются JSON; ServiceLauncher запускает процесс адаптера, LogSink получает журнал. Описание адаптеров и чтение TOML вынесены в substrate-dap-domain и substrate-dap-toml.

**Слой и контекст:** app · debug-adapter

## Установка

```sh
cargo add substrate-dap-app@0.1.0
```

## Пример использования

```rust
use substrate_dap_app::Client;

// Over any pair of streams: here, a pipe that nothing answers on.
let (input, _adapter_end) = std::io::pipe()?;
let (_client_end, output) = std::io::pipe()?;
let client = Client::connect("fake-dap", input, output, |_event| {});
assert_eq!(client.name(), "fake-dap");
# Ok::<(), std::io::Error>(())
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-dap-domain`](../substrate-dap-domain/README.ru.md), [`substrate-framing`](../substrate-framing/README.ru.md), [`substrate-lock`](../substrate-lock/README.ru.md), [`substrate-run-app`](../substrate-run-app/README.ru.md), [`substrate-run-domain`](../substrate-run-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: [`substrate-message`](../substrate-message/README.ru.md), [`substrate-process`](../substrate-process/README.ru.md), [`substrate-run-process`](../substrate-run-process/README.ru.md).
- Ссылаются манифесты крейтов: [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
