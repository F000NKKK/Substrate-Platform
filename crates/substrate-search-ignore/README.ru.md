# substrate-search-ignore

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-search-ignore.svg)](https://crates.io/crates/substrate-search-ignore) [![docs.rs](https://docs.rs/substrate-search-ignore/badge.svg)](https://docs.rs/substrate-search-ignore)

IgnoreWalker реализует FileWalker с учётом .gitignore через ignore. DiskDocuments реализует DocumentSource: проверяет размер и бинарные данные, читает и записывает через предоставленные продуктом TextViews. Поиск совпадений остаётся в domain/app.

**Слой и контекст:** infra · search

## Установка

```sh
cargo add substrate-search-ignore@0.1.1
```

## Пример использования

```rust
use substrate_workspace_domain::TextViews;
use substrate_search_ignore::{DiskDocuments, IgnoreWalker};

let (_walker, _documents) = (IgnoreWalker, DiskDocuments::new(TextViews::default()));
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-workspace-domain`](../substrate-workspace-domain/README.ru.md), [`substrate-search-app`](../substrate-search-app/README.ru.md), [`substrate-search-domain`](../substrate-search-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: [`substrate-message`](../substrate-message/README.ru.md).
- Ссылаются манифесты крейтов: [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
