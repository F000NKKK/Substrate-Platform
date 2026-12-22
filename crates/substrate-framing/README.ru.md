# substrate-framing

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-framing.svg)](https://crates.io/crates/substrate-framing) [![docs.rs](https://docs.rs/substrate-framing/badge.svg)](https://docs.rs/substrate-framing)

Общий формат сообщений LSP и DAP: заголовок Content-Length, пустая строка и указанное количество байтов JSON. write_frame и read_frame работают с любыми Write и BufRead, например каналами дочернего процесса или сокетом. Не интерпретирует сообщения и не управляет сеансами.

**Слой и контекст:** shared kernel · framing

## Установка

```sh
cargo add substrate-framing@0.1.0
```

## Пример использования

```rust
use std::io::Cursor;

use serde_json::json;
use substrate_framing::{read_frame, write_frame};

let mut bytes = Vec::new();
write_frame(&mut bytes, &json!({ "method": "initialize" }))?;
let message = read_frame(&mut Cursor::new(bytes))?;
assert_eq!(message, Some(json!({ "method": "initialize" })));
# Ok::<(), std::io::Error>(())
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: Нет.
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-dap-app`](../substrate-dap-app/README.ru.md), [`substrate-lsp-app`](../substrate-lsp-app/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
