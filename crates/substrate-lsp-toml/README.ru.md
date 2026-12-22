# substrate-lsp-toml

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-lsp-toml.svg)](https://crates.io/crates/substrate-lsp-toml) [![docs.rs](https://docs.rs/substrate-lsp-toml/badge.svg)](https://docs.rs/substrate-lsp-toml)

parse_languages читает TOML-каталог языков продукта в Languages: [language.<id>], extensions, file_names и таблица server, в том числе объявленные client_commands. Формат конфигурации принадлежит только этому адаптеру, предметные типы и запуск серверов отделены.

**Слой и контекст:** infra · language-server

## Установка

```sh
cargo add substrate-lsp-toml@0.3.0
```

## Пример использования

```rust
use substrate_lsp_toml::parse_languages;

let languages = parse_languages(
    r#"
    [language.rust]
    extensions = ["rs"]
    server = { command = "rust-analyzer" }
    "#,
)?;
assert!(languages.find("rust").is_some());
# Ok::<(), substrate_lsp_domain::LspError>(())
```

```toml
[language.example]
extensions = ["ex"]
[language.example.server]
command = "example-lsp"
client_commands = [{ name = "example.showReferences", action = "show_references" }]
```

## Подготовка рабочего пространства

Доверенный каталог, поставляемый вместе с продуктом, может объявить
необязательный шаг подготовки:

```toml
[language.example.server]
command = "example-lsp"
preparation = { marker = "project.toml", command = "example-prepare", args = ["prepare", "--json"], result_field = "manifestPath", initialization_array = "linkedProjects", timeout_ms = 15000 }
```

Когда в корне присутствует файл-маркер, общий нативный хост один раз
выполняет заданную команду при запуске языкового сервера, без обработки
командной оболочкой. Результат — объект JSON с абсолютным путём к файлу
в поле `result_field`. Путь должен оставаться внутри рабочего пространства;
он добавляется в заданный массив параметров инициализации без удаления
остальных параметров. Если маркера нет, параметры не меняются.
Некорректный результат, ошибка процесса или превышение времени (до 30 секунд;
256 КиБ на каждый поток вывода) прерывают запуск сервера. Каталог принадлежит
продукту, а не рабочему пространству.

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-lsp-domain`](../substrate-lsp-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: [`substrate-message`](../substrate-message/README.ru.md).
- Ссылаются манифесты крейтов: Нет.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
