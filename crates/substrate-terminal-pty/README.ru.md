# substrate-terminal-pty

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-terminal-pty.svg)](https://crates.io/crates/substrate-terminal-pty) [![docs.rs](https://docs.rs/substrate-terminal-pty/badge.svg)](https://docs.rs/substrate-terminal-pty)

Реальный кроссплатформенный PTY (Windows, Linux, macOS) через portable-pty. PortablePty запускает оболочку, SystemShells обнаруживает установленные в PATH, default_shell выбирает пользовательскую. Процесс получает системное окружение, не окружение AppImage. Сценарии сеанса реализованы в app.

**Слой и контекст:** infra · terminal

## Установка

```sh
cargo add substrate-terminal-pty@0.1.1
```

## Пример использования

```rust
use substrate_terminal_app::ports::ShellProbe;
use substrate_terminal_pty::SystemShells;

assert!(!SystemShells.default_shell().is_empty());
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-process`](../substrate-process/README.ru.md), [`substrate-terminal-app`](../substrate-terminal-app/README.ru.md), [`substrate-terminal-domain`](../substrate-terminal-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
