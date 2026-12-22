# substrate-search-app

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-search-app.svg)](https://crates.io/crates/substrate-search-app) [![docs.rs](https://docs.rs/substrate-search-app/badge.svg)](https://docs.rs/substrate-search-app)

Сценарии поиска и замены: find, replace и files_containing планируют файлы, используют буферы открытых документов вместо их дисковых версий, находят совпадения и сообщают результаты по файлам. FileWalker и DocumentSource — порты обхода и чтения; реальный диск находится в substrate-search-ignore, запрос и matcher в domain.

**Слой и контекст:** app · search

## Установка

```sh
cargo add substrate-search-app@0.1.0
```

## Пример использования

```rust
use substrate_search_app::DEFAULT_MAX_LINES;

assert!(DEFAULT_MAX_LINES > 0);
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-message`](../substrate-message/README.ru.md), [`substrate-search-domain`](../substrate-search-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-search-ignore`](../substrate-search-ignore/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
