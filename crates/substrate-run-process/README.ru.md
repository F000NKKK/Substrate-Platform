# substrate-run-process

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-run-process.svg)](https://crates.io/crates/substrate-run-process) [![docs.rs](https://docs.rs/substrate-run-process/badge.svg)](https://docs.rs/substrate-run-process)

SystemLauncher реализует ProcessLauncher для реальных процессов с системным окружением, отдельной группой на задачу и перенаправленным выводом. kill_tree завершает процесс и его дочерние процессы, в том числе языковые серверы и отладчики. Единственный unsafe в контексте run — вызов kill(2). Сценариями запуска управляет app.

**Слой и контекст:** infra · run

## Установка

```sh
cargo add substrate-run-process@0.1.0
```

## Пример использования

```rust
use substrate_run_app::{LogSink, spawn};
use substrate_run_domain::Task;
use substrate_run_process::SystemLauncher;

let handle = spawn(&SystemLauncher, &Task::new("true"), LogSink::new())?;
assert!(handle.wait().success);
# Ok::<(), std::io::Error>(())
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-process`](../substrate-process/README.ru.md), [`substrate-run-app`](../substrate-run-app/README.ru.md), [`substrate-run-domain`](../substrate-run-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-dap-app`](../substrate-dap-app/README.ru.md), [`substrate-lsp-app`](../substrate-lsp-app/README.ru.md), [`substrate-installer-process`](../substrate-installer-process/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
