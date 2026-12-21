# tauri-plugin-substrate

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/tauri-plugin-substrate.svg)](https://crates.io/crates/tauri-plugin-substrate) [![docs.rs](https://docs.rs/tauri-plugin-substrate/badge.svg)](https://docs.rs/tauri-plugin-substrate)

Tauri-плагин хоста: единые UI-команды рабочих пространств, ссылок, Git, терминалов, LSP и DAP. Корень композиции создаёт workspace, text views, WriteLock и реестры, регистрирует команды и преобразует типизированные ошибки в Message. Реализация сценариев принадлежит app и адаптерам; контракт команд, событий и разрешений — substrate-host-contract.

**Слой и контекст:** interface · host-ui-contract

## Установка

```sh
cargo add tauri-plugin-substrate@0.3.1
```

## Пример использования

```rust
let builder = tauri::Builder::default().plugin(tauri_plugin_substrate::init());
# let _ = builder;
```

Разрешите `substrate:default` в capabilities приложения. `init_with(Options)` принимает языки, адаптеры отладки и текстовые представления продукта. Features: `dap`, `fs`, `git`, `lsp`, `search`, `state`, `terminal`.

## Связи с крейтами

Прямые зависимости рабочего пространства: [`substrate-dap-app`](../crates/substrate-dap-app/README.ru.md), [`substrate-dap-domain`](../crates/substrate-dap-domain/README.ru.md), [`substrate-git-app`](../crates/substrate-git-app/README.ru.md), [`substrate-git-domain`](../crates/substrate-git-domain/README.ru.md), [`substrate-git-gitcli`](../crates/substrate-git-gitcli/README.ru.md), [`substrate-host-contract`](../crates/substrate-host-contract/README.ru.md), [`substrate-lock`](../crates/substrate-lock/README.ru.md), [`substrate-lsp-app`](../crates/substrate-lsp-app/README.ru.md), [`substrate-lsp-domain`](../crates/substrate-lsp-domain/README.ru.md), [`substrate-message`](../crates/substrate-message/README.ru.md), [`substrate-process`](../crates/substrate-process/README.ru.md), [`substrate-run-app`](../crates/substrate-run-app/README.ru.md), [`substrate-run-process`](../crates/substrate-run-process/README.ru.md), [`substrate-search-app`](../crates/substrate-search-app/README.ru.md), [`substrate-search-domain`](../crates/substrate-search-domain/README.ru.md), [`substrate-search-ignore`](../crates/substrate-search-ignore/README.ru.md), [`substrate-state-json`](../crates/substrate-state-json/README.ru.md), [`substrate-terminal-app`](../crates/substrate-terminal-app/README.ru.md), [`substrate-terminal-domain`](../crates/substrate-terminal-domain/README.ru.md), [`substrate-terminal-pty`](../crates/substrate-terminal-pty/README.ru.md), [`substrate-workspace-app`](../crates/substrate-workspace-app/README.ru.md), [`substrate-workspace-domain`](../crates/substrate-workspace-domain/README.ru.md), [`substrate-workspace-fs`](../crates/substrate-workspace-fs/README.ru.md).

Используется в рабочем пространстве: продуктами или внешними потребителями.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../LICENSE).
