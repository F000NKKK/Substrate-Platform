# substrate-git-gitcli

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-git-gitcli.svg)](https://crates.io/crates/substrate-git-gitcli) [![docs.rs](https://docs.rs/substrate-git-gitcli/badge.svg)](https://docs.rs/substrate-git-gitcli)

Адаптер GitCli запускает исполнительный файл git с пользовательской конфигурацией и преобразует вывод status --porcelain=v2, log, for-each-ref и stash list в предметные типы. Поддерживаются настроенные пользователем hooks, credential helpers и pull.rebase. Порядок операций отвечает WriteLock в app, а не этот крейт.

**Слой и контекст:** infra · source-control

## Установка

```sh
cargo add substrate-git-gitcli@0.1.0
```

## Пример использования

```rust
use std::path::Path;

use substrate_git_app::ports::WorkingTree;
use substrate_git_gitcli::GitCli;
use substrate_workspace_domain::TextViews;

let git = GitCli::new(TextViews::default());
// `None` when the folder isn't in a repository (or git isn't installed).
let _status = git.status(Path::new("."));
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-git-app`](../substrate-git-app/README.ru.md), [`substrate-git-domain`](../substrate-git-domain/README.ru.md), [`substrate-message`](../substrate-message/README.ru.md), [`substrate-process`](../substrate-process/README.ru.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
