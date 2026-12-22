# substrate-installer-domain

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-installer-domain.svg)](https://crates.io/crates/substrate-installer-domain) [![docs.rs](https://docs.rs/substrate-installer-domain/badge.svg)](https://docs.rs/substrate-installer-domain)

Чистая предметная модель установщика: Catalog включает продукт, нагрузки, компоненты и установщик; Source описывает источники; Release и Asset — выпуски; Selection и Why — выбор и причины; Change и Plan — изменения; Needs/check — совместимость; InstalledSet и Event — состояние и прогресс. Идентификаторы, платформы, версии и хеши типизированы и проверяются при создании. Не содержит I/O, сети, процессов, async и serde.

**Слой и контекст:** domain · installer

## Установка

```sh
cargo add substrate-installer-domain@0.1.2
```

## Пример использования

```rust
use substrate_installer_domain::versions::{Version, VersionRequirement};

let newer = Version::new("0.47.1")?;
let older = Version::new("v0.47")?;
assert!(newer.compare(&older).is_gt());
assert!(VersionRequirement::new(">=0.47.0, <0.48")?.matches(&newer));
# Ok::<(), substrate_installer_domain::versions::VersionError>(())
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: Нет.
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-installer-app`](../substrate-installer-app/README.ru.md), [`substrate-installer-data`](../substrate-installer-data/README.ru.md), [`substrate-installer-archive`](../substrate-installer-archive/README.ru.md), [`substrate-installer-fs`](../substrate-installer-fs/README.ru.md), [`substrate-installer-http`](../substrate-installer-http/README.ru.md), [`substrate-installer-process`](../substrate-installer-process/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
