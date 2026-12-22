# substrate-installer-app

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-installer-app.svg)](https://crates.io/crates/substrate-installer-app) [![docs.rs](https://docs.rs/substrate-installer-app/badge.svg)](https://docs.rs/substrate-installer-app)

Движок установки: listing получает доступные совместимые релизы; plans строит план выбора, установки, обновления, удаления, проверяет конфликты и установленные компоненты. Installer::apply выполняет план с одновременной либо предварительной загрузкой, обновляет хранилище и сообщает события. CancelToken управляет паузой, продолжением и отменой. Все внешние операции проходят через порты ReleaseSource, Downloader, Unpacker, InstalledStore, ToolRunner, InstallLayout, InstallFiles, ProductInstaller, SystemDetector и EventSink; тесты используют подменные реализации.

**Слой и контекст:** app · installer

## Установка

```sh
cargo add substrate-installer-app@0.1.3
```

## Пример использования

```rust
use substrate_installer_app::control::CancelToken;

let token = CancelToken::new();
token.pause();
token.cancel(); // a paused operation wakes up and stops
assert!(token.check().is_err());
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-installer-domain`](../substrate-installer-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-installer-data`](../substrate-installer-data/README.ru.md), [`substrate-installer-archive`](../substrate-installer-archive/README.ru.md), [`substrate-installer-fs`](../substrate-installer-fs/README.ru.md), [`substrate-installer-http`](../substrate-installer-http/README.ru.md), [`substrate-installer-process`](../substrate-installer-process/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
