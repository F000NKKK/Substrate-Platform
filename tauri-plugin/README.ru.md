# tauri-plugin-substrate

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/tauri-plugin-substrate.svg)](https://crates.io/crates/tauri-plugin-substrate) [![docs.rs](https://docs.rs/tauri-plugin-substrate/badge.svg)](https://docs.rs/tauri-plugin-substrate)

Tauri-плагин хоста: единые UI-команды рабочих пространств, ссылок, Git, терминалов, LSP и DAP. Корень композиции создаёт workspace, text views, WriteLock и реестры, регистрирует команды и преобразует типизированные ошибки в Message. Реализация сценариев принадлежит app и адаптерам; контракт команд, событий и разрешений — substrate-host-contract.

**Слой и контекст:** interface · host-ui-contract

## Установка

Указана версия исходников кандидата 0.7. До публикации используйте соответствующую path-зависимость из checkout; команда `cargo add` предназначена для опубликованной версии.

```sh
cargo add tauri-plugin-substrate@0.5.0
```

## Пример использования

```rust
let builder = tauri::Builder::default().plugin(tauri_plugin_substrate::init());
# let _ = builder;
```

Разрешите `substrate:default` в capabilities приложения. `init_with(Options)` принимает языки, адаптеры отладки и текстовые представления продукта. Features: `dap`, `fs`, `git`, `lsp`, `search`, `state`, `terminal`.

## Исходники кандидата 0.7.0

Для кандидата 0.7 включайте `lsp` и `fs`, если проверяемые кодовые действия могут создавать файл. Нативная команда `file_create_workspace` проверяет границу рабочего пространства и канонического родителя, создаёт один файл эксклюзивно. UI и плагин согласуют поддержку; смешивание исходников и старого релиза не даёт её автоматически. См. [интеграцию](../docs/editor-intelligence.ru.md).

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-dap-app`](../crates/substrate-dap-app/README.ru.md) (необязательная), [`substrate-dap-domain`](../crates/substrate-dap-domain/README.ru.md) (необязательная), [`substrate-git-app`](../crates/substrate-git-app/README.ru.md) (необязательная), [`substrate-git-domain`](../crates/substrate-git-domain/README.ru.md) (необязательная), [`substrate-git-gitcli`](../crates/substrate-git-gitcli/README.ru.md) (необязательная), [`substrate-lsp-app`](../crates/substrate-lsp-app/README.ru.md) (необязательная), [`substrate-lsp-domain`](../crates/substrate-lsp-domain/README.ru.md) (необязательная), [`substrate-search-app`](../crates/substrate-search-app/README.ru.md) (необязательная), [`substrate-search-domain`](../crates/substrate-search-domain/README.ru.md) (необязательная), [`substrate-search-ignore`](../crates/substrate-search-ignore/README.ru.md) (необязательная), [`substrate-terminal-app`](../crates/substrate-terminal-app/README.ru.md) (необязательная), [`substrate-terminal-domain`](../crates/substrate-terminal-domain/README.ru.md) (необязательная), [`substrate-terminal-pty`](../crates/substrate-terminal-pty/README.ru.md) (необязательная), [`substrate-host-contract`](../crates/substrate-host-contract/README.ru.md), [`substrate-lock`](../crates/substrate-lock/README.ru.md), [`substrate-message`](../crates/substrate-message/README.ru.md), [`substrate-process`](../crates/substrate-process/README.ru.md), [`substrate-run-app`](../crates/substrate-run-app/README.ru.md) (необязательная), [`substrate-run-domain`](../crates/substrate-run-domain/README.ru.md) (необязательная), [`substrate-run-process`](../crates/substrate-run-process/README.ru.md) (необязательная), [`substrate-workspace-app`](../crates/substrate-workspace-app/README.ru.md), [`substrate-workspace-domain`](../crates/substrate-workspace-domain/README.ru.md), [`substrate-workspace-fs`](../crates/substrate-workspace-fs/README.ru.md), [`substrate-state-json`](../crates/substrate-state-json/README.ru.md) (необязательная).
- Зависимости сборки: [`substrate-host-contract`](../crates/substrate-host-contract/README.ru.md).
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: Нет.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../LICENSE).
