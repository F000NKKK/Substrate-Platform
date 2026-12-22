# substrate-project-domain

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-project-domain.svg)](https://crates.io/crates/substrate-project-domain) [![docs.rs](https://docs.rs/substrate-project-domain/badge.svg)](https://docs.rs/substrate-project-domain)

Модель решений и проектов: Solution, Project, ProjectEntry, Configuration, Section; ProjectStandard определяет тип проекта, ProjectError описывает ошибки открытия и порядка сборки. Секции и упорядоченные свойства сохраняют незнакомые модели данные. Чистые типы без I/O и serde. Форматы продукта и каталог стандартов находятся в app/toml.

**Слой и контекст:** domain · project-model

## Установка

```sh
cargo add substrate-project-domain@0.1.0
```

## Пример использования

```rust
use substrate_project_domain::ProjectStandard;

let standards = [ProjectStandard {
    id: "rust".into(),
    detect_files: vec!["Cargo.toml".into()],
}];
let files = vec!["Cargo.toml".to_string()];
assert_eq!(ProjectStandard::detect(&files, &standards).as_deref(), Some("rust"));
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-message`](../substrate-message/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-host-contract`](../substrate-host-contract/README.ru.md), [`substrate-project-app`](../substrate-project-app/README.ru.md), [`substrate-project-toml`](../substrate-project-toml/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
