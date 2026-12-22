# substrate-host-contract

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-host-contract.svg)](https://crates.io/crates/substrate-host-contract) [![docs.rs](https://docs.rs/substrate-host-contract/badge.svg)](https://docs.rs/substrate-host-contract)

Единый каталог команд хоста, имён событий и шаблонов сообщений, из которого генерируется TypeScript. Отсюда формируются разрешения, регистрация обработчиков и UI-контракт. Реализация команд остаётся в Tauri-плагине и предметных модулях; сами шаблоны определяются в соответствующем модуле через substrate-message.

**Слой и контекст:** interface · host-ui-contract

## Установка

Указана версия исходников кандидата 0.7. До публикации используйте соответствующую path-зависимость из checkout; команда `cargo add` предназначена для опубликованной версии.

```sh
cargo add substrate-host-contract@0.1.4
```

## Пример использования

```rust
use substrate_host_contract::commands::{SUBSTRATE, names};

assert!(names(SUBSTRATE).contains(&"git_status"));
```

```sh
cargo run -p substrate-host-contract --all-features --bin substrate-messages
```

## Исходники кандидата 0.7.0

В группе `fs` кандидата добавлена `file_create_workspace` для эксклюзивного проверяемого создания. При изменении команд согласованно генерируйте TypeScript и разрешения; UI не должен считать, что старый хост поддерживает создание ресурсов. Возможность согласуется при инициализации LSP.

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-dap-domain`](../substrate-dap-domain/README.ru.md) (необязательная), [`substrate-git-domain`](../substrate-git-domain/README.ru.md) (необязательная), [`substrate-lsp-domain`](../substrate-lsp-domain/README.ru.md) (необязательная), [`substrate-search-domain`](../substrate-search-domain/README.ru.md) (необязательная), [`substrate-terminal-domain`](../substrate-terminal-domain/README.ru.md) (необязательная), [`substrate-workspace-fs`](../substrate-workspace-fs/README.ru.md) (необязательная), [`substrate-message`](../substrate-message/README.ru.md), [`substrate-process`](../substrate-process/README.ru.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.ru.md), [`substrate-project-domain`](../substrate-project-domain/README.ru.md) (необязательная), [`substrate-state-json`](../substrate-state-json/README.ru.md) (необязательная).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
