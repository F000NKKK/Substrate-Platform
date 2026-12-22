# substrate-lock

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-lock.svg)](https://crates.io/crates/substrate-lock) [![docs.rs](https://docs.rs/substrate-lock/badge.svg)](https://docs.rs/substrate-lock)

Locked и ReadWrite предоставляют guard Mutex/RwLock даже после паники потока, удерживавшего блокировку. Для журналов и реестров, которые должны пережить падение обратного вызова. Если паника способна оставить данные частично записанными, следует использовать обычный lock() и обработать результат самостоятельно.

**Слой и контекст:** shared kernel · lock

## Установка

```sh
cargo add substrate-lock@0.1.1
```

## Пример использования

```rust
use std::sync::Mutex;

use substrate_lock::Locked;

let counter = Mutex::new(1);
*counter.locked() += 1;
assert_eq!(*counter.locked(), 2);
assert_eq!(*counter.try_locked().unwrap(), 2);
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: Нет.
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-dap-app`](../substrate-dap-app/README.ru.md), [`substrate-installer-data`](../substrate-installer-data/README.ru.md), [`substrate-lsp-app`](../substrate-lsp-app/README.ru.md), [`substrate-run-app`](../substrate-run-app/README.ru.md), [`substrate-terminal-app`](../substrate-terminal-app/README.ru.md), [`substrate-workspace-fs`](../substrate-workspace-fs/README.ru.md), [`substrate-workspace-app`](../substrate-workspace-app/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
