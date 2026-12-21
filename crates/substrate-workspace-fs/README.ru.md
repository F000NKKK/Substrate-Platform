# substrate-workspace-fs

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-workspace-fs.svg)](https://crates.io/crates/substrate-workspace-fs) [![docs.rs](https://docs.rs/substrate-workspace-fs/badge.svg)](https://docs.rs/substrate-workspace-fs)

Реальный файловый адаптер: dir перечисляет и изменяет папки, copy_new и read_text копируют и читают файлы; DirectoryWatcher объединяет внешние изменения в пакеты; DiskPaths разрешает пути. Используется для дерева, открытия и сохранения, Copy/Paste. Право трогать путь хост проверяет через Workspace::check до обращения к адаптеру.

Для проверенной пакетной правки `replace_text_batch` сравнивает точные снимки предпросмотра, заранее готовит соседние новые файлы и резервные копии, затем атомарно заменяет каждый файл. При обычном сбое откатывает предыдущие изменения, не затирая параллельное редактирование; при неудаче отката возвращает пути сохранённых резервных копий. Это не атомарная транзакция нескольких файлов при аварийном завершении. Хост заранее проверяет право на каждый путь.

**Слой и контекст:** infra · workspace

## Установка

```sh
cargo add substrate-workspace-fs@0.1.1
```

## Пример использования

```rust
use substrate_workspace_fs::dir;

let folder = std::env::temp_dir().join("substrate-workspace-fs-readme");
std::fs::create_dir_all(&folder)?;
dir::create_file(&folder.join("a.txt"))?;
let names: Vec<_> = dir::list(&folder)?.into_iter().map(|entry| entry.name).collect();
assert_eq!(names, ["a.txt"]);
dir::remove(&folder)?;
# Ok::<(), std::io::Error>(())
```

## Связи с крейтами

Прямые зависимости рабочего пространства: [`substrate-lock`](../substrate-lock/README.ru.md), [`substrate-message`](../substrate-message/README.ru.md), [`substrate-workspace-app`](../substrate-workspace-app/README.ru.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.ru.md).

Используется в рабочем пространстве: [`substrate-host-contract`](../substrate-host-contract/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
