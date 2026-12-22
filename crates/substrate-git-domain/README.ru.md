# substrate-git-domain

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-git-domain.svg)](https://crates.io/crates/substrate-git-domain) [![docs.rs](https://docs.rs/substrate-git-domain/badge.svg)](https://docs.rs/substrate-git-domain)

Предметные типы Git: состояние репозитория, изменения, ветви, фиксации, stash, различия и типизированный GitError с переводимыми сообщениями. Не запускает git и не задаёт DTO интерфейса; app определяет порты, gitcli их реализует, Tauri преобразует типы для UI.

**Слой и контекст:** domain · source-control

## Установка

```sh
cargo add substrate-git-domain@0.1.0
```

## Пример использования

```rust
use substrate_git_domain::remotes::clone_directory_name;

assert_eq!(
    clone_directory_name("https://github.com/owner/Some-App.git"),
    "Some-App"
);
```

## Связи с крейтами

- Прямые зависимости рабочего пространства: [`substrate-message`](../substrate-message/README.ru.md).
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: [`substrate-git-app`](../substrate-git-app/README.ru.md), [`substrate-host-contract`](../substrate-host-contract/README.ru.md), [`substrate-git-gitcli`](../substrate-git-gitcli/README.ru.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.ru.md).

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
