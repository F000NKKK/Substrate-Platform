# substrate-project-app

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-project-app.svg)](https://crates.io/crates/substrate-project-app) [![docs.rs](https://docs.rs/substrate-project-app/badge.svg)](https://docs.rs/substrate-project-app)

Читает и сохраняет решения и проекты через зарегистрированные продуктом SolutionFormat и ProjectFormat. Formats выбирает первый формат, способный прочитать файл; сохранение под другим форматом преобразует его. Ошибки представлены ProjectError. Конкретные форматы (.sln, .csproj и другие) реализуются продуктом; модель относится к domain.

**Слой и контекст:** app · project-model

## Установка

```sh
cargo add substrate-project-app@0.1.0
```

## Пример использования

```rust
use std::path::Path;

use substrate_project_app::Formats;

let formats = Formats::default();
assert!(formats.load_solution(Path::new("App.sln")).is_err());
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-message`](../substrate-message/README.ru.md), [`substrate-project-domain`](../substrate-project-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: Нет.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
