# substrate-installer-fs

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-installer-fs.svg)](https://crates.io/crates/substrate-installer-fs) [![docs.rs](https://docs.rs/substrate-installer-fs/badge.svg)](https://docs.rs/substrate-installer-fs)

HomeLayout определяет размещение products, components, cache и staging под выбранным home; DiskFiles перемещает staging в итоговую папку, сохраняет старую до успешной замены, поддерживает копирование между дисками и Contents/Home у macOS bundle. HostProducts устанавливает AppImage или файлы Debian и .desktop на Linux, запускает тихий setup на Windows, распаковывает .app и создаёт ссылку в ~/Applications на macOS. Чистые платформенные планы тестируются на всех хостах; Unpacker, ToolRunner и InstalledStore передаются через порты.

**Слой и контекст:** infra · installer

## Установка

```sh
cargo add substrate-installer-fs@0.1.4
```

## Пример использования

```rust
use substrate_installer_app::ports::placement::{InstallFiles, InstallLayout};
use substrate_installer_fs::{DiskFiles, HomeLayout};

let home = tempfile::tempdir()?;
let layout = HomeLayout::new(home.path());
let destination = home.path().join("components/jdk/21");
let staging = layout.staging(&destination);
std::fs::create_dir_all(&staging)?;
std::fs::write(staging.join("release"), "21")?;

let placed = DiskFiles.promote(&staging, &destination)?;
assert_eq!(std::fs::read_to_string(placed.join("release"))?, "21");
# Ok::<(), Box<dyn std::error::Error>>(())
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-installer-app`](../substrate-installer-app/README.ru.md), [`substrate-installer-domain`](../substrate-installer-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: Нет.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
