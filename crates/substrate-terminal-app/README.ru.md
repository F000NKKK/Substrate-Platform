# substrate-terminal-app

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-terminal-app.svg)](https://crates.io/crates/substrate-terminal-app) [![docs.rs](https://docs.rs/substrate-terminal-app/badge.svg)](https://docs.rs/substrate-terminal-app)

spawn_utf8 запускает сеанс терминала и передаёт вывод текстом; detect_shells перечисляет доступные оболочки. PtyOpener, Session и ShellProbe — порты адаптера. Управляет жизненным циклом: запуск, запись, изменение размера, остановка. Типы и реальный PTY разделены в domain/pty.

**Слой и контекст:** app · terminal

## Установка

```sh
cargo add substrate-terminal-app@0.1.0
```

## Пример использования

```rust
use substrate_terminal_app::detect_shells;
use substrate_terminal_app::ports::ShellProbe;

struct Machine;

impl ShellProbe for Machine {
    fn is_installed(&self, program: &str) -> bool {
        program == "bash"
    }

    fn default_shell(&self) -> String {
        "/bin/sh".to_string()
    }
}

let shells = detect_shells(&Machine);
assert!(!shells.is_empty());
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-lock`](../substrate-lock/README.ru.md), [`substrate-terminal-domain`](../substrate-terminal-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-terminal-pty`](../substrate-terminal-pty/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
