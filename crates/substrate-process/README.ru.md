# substrate-process

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-process.svg)](https://crates.io/crates/substrate-process) [![docs.rs](https://docs.rs/substrate-process/badge.svg)](https://docs.rs/substrate-process)

Запускает программы с системным окружением, очищая переменные runtime AppImage: command, start. Открывает ссылки и файлы через приложения системы (open_link, open_path, reveal), возвращает ProcessError. Для построчного вывода следует использовать substrate-run-app и substrate-run-process.

**Слой и контекст:** infra · process

## Установка

```sh
cargo add substrate-process@0.1.0
```

## Пример использования

```rust
let mut ls = substrate_process::command("ls");
ls.arg("-l");
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-message`](../substrate-message/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-dap-app`](../substrate-dap-app/README.ru.md), [`substrate-host-contract`](../substrate-host-contract/README.ru.md), [`substrate-git-gitcli`](../substrate-git-gitcli/README.ru.md), [`substrate-installer-process`](../substrate-installer-process/README.ru.md), [`substrate-run-process`](../substrate-run-process/README.ru.md), [`substrate-terminal-pty`](../substrate-terminal-pty/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
