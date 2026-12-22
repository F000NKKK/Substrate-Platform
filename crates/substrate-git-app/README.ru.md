# substrate-git-app

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-git-app.svg)](https://crates.io/crates/substrate-git-app) [![docs.rs](https://docs.rs/substrate-git-app/badge.svg)](https://docs.rs/substrate-git-app)

Сценарии системы управления версиями: порты WorkingTree, History, Diffs, Branches, Stashes, Remotes, Settings; WriteLock сериализует изменения, ветвление, stash и синхронизацию, чтение непосредственно обращается к порту. Системный git запускается адаптером substrate-git-gitcli, типы находятся в substrate-git-domain.

**Слой и контекст:** app · source-control

## Установка

```sh
cargo add substrate-git-app@0.1.0
```

## Пример использования

```rust
use substrate_git_app::WriteLock;

let lock = WriteLock::new();
let held = lock.hold();
drop(held);
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-git-domain`](../substrate-git-domain/README.ru.md), [`substrate-message`](../substrate-message/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-git-gitcli`](../substrate-git-gitcli/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
