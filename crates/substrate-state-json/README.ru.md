# substrate-state-json

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-state-json.svg)](https://crates.io/crates/substrate-state-json) [![docs.rs](https://docs.rs/substrate-state-json/badge.svg)](https://docs.rs/substrate-state-json)

Сохранение небольшого состояния IDE: read_json возвращает пустой объект для отсутствующего или повреждённого файла; write_json атомарно заменяет файл через соседний временный; private_dir создаёт локальную папку проекта вне контроля версий. WORKSPACE_FILE и APP_STATE_FILE задают имена файлов. Выбор сохраняемых данных принадлежит продукту.

**Слой и контекст:** infra · ide-state

## Установка

```sh
cargo add substrate-state-json@0.1.0
```

## Пример использования

```rust
use substrate_state_json::{read_json, write_json};

let file = std::env::temp_dir().join(format!("state-json-doc-{}.json", std::process::id()));
write_json(&file, &serde_json::json!({ "open": ["a.rs"] }))?;
assert_eq!(read_json(&file)["open"][0], "a.rs");
std::fs::remove_file(&file)?;
# Ok::<(), Box<dyn std::error::Error>>(())
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-message`](../substrate-message/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-host-contract`](../substrate-host-contract/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
