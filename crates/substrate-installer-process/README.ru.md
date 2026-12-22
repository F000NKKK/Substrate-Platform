# substrate-installer-process

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-installer-process.svg)](https://crates.io/crates/substrate-installer-process) [![docs.rs](https://docs.rs/substrate-installer-process/badge.svg)](https://docs.rs/substrate-installer-process)

ProcessToolRunner выполняет типизированный ToolCommand через реальные rustup и cargo с системным окружением, выводом stdout/stderr и отдельной группой процессов. На Unix пауза посылает SIGSTOP, на остальных системах ожидает окончания шага, при отмене уничтожает дерево. Возвращает путь cargo bin или установленной программы. RustupBootstrap при отсутствии rustup скачивает rustup-init через внедрённый RustupInitFetcher, запускает без установки toolchain по умолчанию и удаляет временный файл; без bootstrap возвращает ошибку Unavailable.

**Слой и контекст:** infra · installer

## Установка

```sh
cargo add substrate-installer-process@0.1.4
```

## Пример использования

```rust
use substrate_installer_process::{CargoBin, ProcessSystemDetector, ProcessToolRunner, host_platform};

if let (Some(bin), Some(platform)) = (CargoBin::from_environment(), host_platform()) {
    let _runner = ProcessToolRunner::new(bin.clone(), platform);
    let _detector = ProcessSystemDetector::new(bin);
}
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-installer-app`](../substrate-installer-app/README.ru.md), [`substrate-installer-domain`](../substrate-installer-domain/README.ru.md), [`substrate-process`](../substrate-process/README.ru.md), [`substrate-run-process`](../substrate-run-process/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: Нет.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
