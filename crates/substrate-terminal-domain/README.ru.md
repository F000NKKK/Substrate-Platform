# substrate-terminal-domain

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-terminal-domain.svg)](https://crates.io/crates/substrate-terminal-domain) [![docs.rs](https://docs.rs/substrate-terminal-domain/badge.svg)](https://docs.rs/substrate-terminal-domain)

Типы терминала: TerminalSize, Shell, SessionOptions, TerminalError; Utf8Chunker декодирует поток, сохраняя целостность UTF-8 символа даже при разрыве между чтениями. Без I/O и serde; открытие PTY и обнаружение оболочек выполняют app/pty.

**Слой и контекст:** domain · terminal

## Установка

```sh
cargo add substrate-terminal-domain@0.1.0
```

## Пример использования

```rust
use substrate_terminal_domain::Utf8Chunker;

let bytes = "héllo".as_bytes();
let mut chunker = Utf8Chunker::new();
let mut text = chunker.push(&bytes[..2]);
text.push_str(&chunker.push(&bytes[2..]));
assert_eq!(text, "héllo");
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-message`](../substrate-message/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-host-contract`](../substrate-host-contract/README.ru.md), [`substrate-terminal-pty`](../substrate-terminal-pty/README.ru.md), [`substrate-terminal-app`](../substrate-terminal-app/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
