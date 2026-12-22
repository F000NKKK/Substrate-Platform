# substrate-run-domain

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-run-domain.svg)](https://crates.io/crates/substrate-run-domain) [![docs.rs](https://docs.rs/substrate-run-domain/badge.svg)](https://docs.rs/substrate-run-domain)

Типы запуска: Task, TaskExit, Level, LogLine; именованные многошаговые workflow (File, Definition, Step, Outcome) с подстановкой ${VAR}. Чистые данные и правила без процессов, потоков и serde. Исполнение и чтение workflow относятся к app/process/toml.

**Слой и контекст:** domain · run

## Установка

```sh
cargo add substrate-run-domain@0.1.0
```

## Пример использования

```rust
use substrate_run_domain::Task;

let task = Task::new("cargo").arg("build").cwd("/work");
assert_eq!(task.command_line(), "$ cargo build");
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: Нет.
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-dap-app`](../substrate-dap-app/README.ru.md), [`substrate-lsp-app`](../substrate-lsp-app/README.ru.md), [`substrate-run-app`](../substrate-run-app/README.ru.md), [`substrate-run-process`](../substrate-run-process/README.ru.md), [`substrate-run-toml`](../substrate-run-toml/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
