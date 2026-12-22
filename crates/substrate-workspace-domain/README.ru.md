# substrate-workspace-domain

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-workspace-domain.svg)](https://crates.io/crates/substrate-workspace-domain) [![docs.rs](https://docs.rs/substrate-workspace-domain/badge.svg)](https://docs.rs/substrate-workspace-domain)

Типы рабочего пространства: Roots, WorkspaceError, DirectoryEntry, EntryKind, TextView и TextViews для чтения пользовательских форматов как текста. Без I/O и serde; описывает общие ограничения доступа и текстовые представления. Разрешение путей и доступ к диску выполняются отдельными крейтами.

**Слой и контекст:** domain · workspace

## Установка

```sh
cargo add substrate-workspace-domain@0.1.0
```

## Пример использования

```rust
use std::path::Path;

use substrate_workspace_domain::Roots;

let mut roots = Roots::default();
roots.admit(Path::new("/work/app"));
assert!(roots.covers(Path::new("/work/app/src/main.rs")));
assert!(!roots.covers(Path::new("/work/other")));
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-message`](../substrate-message/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-host-contract`](../substrate-host-contract/README.ru.md), [`substrate-git-gitcli`](../substrate-git-gitcli/README.ru.md), [`substrate-search-ignore`](../substrate-search-ignore/README.ru.md), [`substrate-workspace-fs`](../substrate-workspace-fs/README.ru.md), [`substrate-workspace-app`](../substrate-workspace-app/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
