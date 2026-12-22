# substrate-lsp-app

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-lsp-app.svg)](https://crates.io/crates/substrate-lsp-app) [![docs.rs](https://docs.rs/substrate-lsp-app/badge.svg)](https://docs.rs/substrate-lsp-app)

Клиент LSP сопоставляет запросы и ответы по ID, передаёт уведомления в обе стороны, отвечает на запросы сервера, включая обновления semantic tokens, CodeLens и inlay hints. Управляет didOpen/didChange/didClose и initialize…exit. Поддерживаемые клиентские команды задаёт вызывающая сторона при инициализации; сервер получает их через experimental capability. Аргументы и результаты остаются JSON; запуск выполняется через ServiceLauncher, журнал через LogSink.

**Слой и контекст:** app · language-server

## Установка

Указана версия исходников кандидата 0.7. До публикации используйте соответствующую path-зависимость из checkout; команда `cargo add` предназначена для опубликованной версии.

```sh
cargo add substrate-lsp-app@0.5.0
```

## Пример использования

```rust
use substrate_lsp_app::Client;

// Over any pair of streams: here, a pipe that nothing answers on.
let (input, _server_end) = std::io::pipe()?;
let (_client_end, output) = std::io::pipe()?;
let client = Client::connect("fake-ls", input, output, |_notification| {});
assert_eq!(client.name(), "fake-ls");
# Ok::<(), std::io::Error>(())
```

## Исходники кандидата 0.7.0

В исходниках кандидата 0.7 `Client::initialize_with_features` принимает `ClientFeatures` (семантические токены, поддерживаемые клиентские команды и создание ресурсов). Старый `initialize` оставляет только текстовые правки. Создание включается, только если хост может безопасно проверить и применить его. Клиент объявляет сворачивание, форматирование, code action/resolve и навигацию; продукт учитывает ответ сервера. Настоящий rust-analyzer проверяется отдельно от имитаций потоков.

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-framing`](../substrate-framing/README.ru.md), [`substrate-lock`](../substrate-lock/README.ru.md), [`substrate-lsp-domain`](../substrate-lsp-domain/README.ru.md), [`substrate-run-app`](../substrate-run-app/README.ru.md), [`substrate-run-domain`](../substrate-run-domain/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: [`substrate-message`](../substrate-message/README.ru.md), [`substrate-run-process`](../substrate-run-process/README.ru.md).
- Ссылаются манифесты крейтов: [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
