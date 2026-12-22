# substrate-message

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-message.svg)](https://crates.io/crates/substrate-message) [![docs.rs](https://docs.rs/substrate-message/badge.svg)](https://docs.rs/substrate-message)

Общее ядро пользовательских сообщений: Message содержит английский шаблон с {name} и значения подстановок; макрос messages! объявляет шаблоны модуля. UI переводит текст по английскому ключу. Типы ошибок принадлежат контекстам и преобразуются в Message на интерфейсной границе; TypeScript-копия генерируется host-contract.

**Слой и контекст:** shared kernel · message

## Установка

```sh
cargo add substrate-message@0.1.0
```

## Пример использования

```rust
use substrate_message::Message;

let message = Message::new("{path} already exists").arg("path", "/a");
assert_eq!(message.to_string(), "/a already exists");
assert_eq!(Message::verbatim("raw").to_string(), "raw");
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: Нет.
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-dap-app`](../substrate-dap-app/README.ru.md), [`substrate-dap-domain`](../substrate-dap-domain/README.ru.md), [`substrate-git-app`](../substrate-git-app/README.ru.md), [`substrate-dap-toml`](../substrate-dap-toml/README.ru.md), [`substrate-host-contract`](../substrate-host-contract/README.ru.md), [`substrate-git-domain`](../substrate-git-domain/README.ru.md), [`substrate-git-gitcli`](../substrate-git-gitcli/README.ru.md), [`substrate-lsp-app`](../substrate-lsp-app/README.ru.md), [`substrate-lsp-domain`](../substrate-lsp-domain/README.ru.md), [`substrate-lsp-toml`](../substrate-lsp-toml/README.ru.md), [`substrate-project-domain`](../substrate-project-domain/README.ru.md), [`substrate-process`](../substrate-process/README.ru.md), [`substrate-project-app`](../substrate-project-app/README.ru.md), [`substrate-project-toml`](../substrate-project-toml/README.ru.md), [`substrate-search-app`](../substrate-search-app/README.ru.md), [`substrate-search-domain`](../substrate-search-domain/README.ru.md), [`substrate-search-ignore`](../substrate-search-ignore/README.ru.md), [`substrate-state-json`](../substrate-state-json/README.ru.md), [`substrate-terminal-domain`](../substrate-terminal-domain/README.ru.md), [`substrate-workspace-fs`](../substrate-workspace-fs/README.ru.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
