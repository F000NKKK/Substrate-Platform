# substrate-search-domain

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-search-domain.svg)](https://crates.io/crates/substrate-search-domain) [![docs.rs](https://docs.rs/substrate-search-domain/badge.svg)](https://docs.rs/substrate-search-domain)

Предметные типы поиска: SearchQuery задаёт регистр, слово и синтаксис перечислениями, Matcher, FileMask, LineHit, Layout, Scope, результаты и SearchError. Вычисления регулярных выражений и glob выполняются без I/O; обход и чтение файлов вынесены в адаптер.

**Слой и контекст:** domain · search

## Установка

```sh
cargo add substrate-search-domain@0.1.1
```

## Пример использования

```rust
use substrate_search_domain::pattern::Matcher;
use substrate_search_domain::query::SearchQuery;

let query = SearchQuery { pattern: "needle".into(), ..SearchQuery::default() };
let matcher = Matcher::new(&query).expect("a valid pattern");
assert_eq!(matcher.find_all("a Needle here", 10), [(2, 8)]);
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-message`](../substrate-message/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-host-contract`](../substrate-host-contract/README.ru.md), [`substrate-search-app`](../substrate-search-app/README.ru.md), [`substrate-search-ignore`](../substrate-search-ignore/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
