# substrate-workspace-app

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-workspace-app.svg)](https://crates.io/crates/substrate-workspace-app) [![docs.rs](https://docs.rs/substrate-workspace-app/badge.svg)](https://docs.rs/substrate-workspace-app)

Workspace содержит открытые пользователем папки и текущий проект. Workspace::check и Boundary проверяют, находится ли путь внутри них, используя порт PathResolver. Это единая граница, которую должны проверять команды хоста. Типы находятся в domain, реальная файловая система в fs.

**Слой и контекст:** app · workspace

## Установка

```sh
cargo add substrate-workspace-app@0.1.0
```

## Пример использования

```rust
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use substrate_workspace_app::Workspace;
use substrate_workspace_app::ports::PathResolver;

#[derive(Debug)]
struct Disk;

impl PathResolver for Disk {
    fn canonicalize(&self, path: &Path) -> io::Result<PathBuf> {
        path.canonicalize()
    }
}

let workspace = Workspace::new(Arc::new(Disk));
let here = std::env::temp_dir();
workspace.open(&here)?;
assert!(workspace.check(&here.join("not-yet-created.txt")).is_ok());
# Ok::<(), substrate_workspace_domain::WorkspaceError>(())
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-lock`](../substrate-lock/README.ru.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-workspace-fs`](../substrate-workspace-fs/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
