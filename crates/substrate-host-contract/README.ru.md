# substrate-host-contract

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-host-contract.svg)](https://crates.io/crates/substrate-host-contract) [![docs.rs](https://docs.rs/substrate-host-contract/badge.svg)](https://docs.rs/substrate-host-contract)

Единый каталог команд хоста, имён событий и шаблонов сообщений, из которого генерируется TypeScript. Отсюда формируются разрешения, регистрация обработчиков и UI-контракт. Реализация команд остаётся в Tauri-плагине и предметных модулях; сами шаблоны определяются в соответствующем модуле через substrate-message.

**Слой и контекст:** interface · host-ui-contract

## Установка

```sh
cargo add substrate-host-contract@0.1.2
```

## Пример использования

```rust
use substrate_host_contract::commands::{SUBSTRATE, names};

assert!(names(SUBSTRATE).contains(&"git_status"));
```

```sh
cargo run -p substrate-host-contract --all-features --bin substrate-messages
```

## Связи с крейтами

Прямые зависимости рабочего пространства: [`substrate-dap-domain`](../substrate-dap-domain/README.ru.md), [`substrate-git-domain`](../substrate-git-domain/README.ru.md), [`substrate-lsp-domain`](../substrate-lsp-domain/README.ru.md), [`substrate-message`](../substrate-message/README.ru.md), [`substrate-process`](../substrate-process/README.ru.md), [`substrate-project-domain`](../substrate-project-domain/README.ru.md), [`substrate-search-domain`](../substrate-search-domain/README.ru.md), [`substrate-state-json`](../substrate-state-json/README.ru.md), [`substrate-terminal-domain`](../substrate-terminal-domain/README.ru.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.ru.md), [`substrate-workspace-fs`](../substrate-workspace-fs/README.ru.md).

Используется в рабочем пространстве: [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
