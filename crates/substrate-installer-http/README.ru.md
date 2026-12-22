# substrate-installer-http

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-installer-http.svg)](https://crates.io/crates/substrate-installer-http) [![docs.rs](https://docs.rs/substrate-installer-http/badge.svg)](https://docs.rs/substrate-installer-http)

HTTP-адаптеры на ureq/rustls. HttpReleaseSource читает GitHub releases, архивы тегов, версии crates.io и цели rustup, исключая черновики и yanked-версии; учитывает размеры и SHA-256. HttpDownloader пишет в .part, возобновляет Range-запросом, проверяет SHA-256 и переименовывает результат, передаёт прогресс и учитывает CancelToken. HttpClient объединяет опциональный GitHub-токен и ETag-кеш ответов; лимит запросов может использовать кеш. Получение учётных данных, распаковка и установка вне этого крейта.

**Слой и контекст:** infra · installer

## Установка

```sh
cargo add substrate-installer-http@0.1.3
```

## Пример использования

```rust
use substrate_installer_http::{ClientConfig, HttpClient, HttpDownloader, HttpReleaseSource};

let client = HttpClient::new(ClientConfig::new("my-installer/1.0").with_cache_dir("/tmp/http"));
let releases = HttpReleaseSource::new(client.clone());
let downloader = HttpDownloader::new(client);
# let _ = (releases, downloader);
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-installer-app`](../substrate-installer-app/README.ru.md), [`substrate-installer-domain`](../substrate-installer-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: Нет.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
