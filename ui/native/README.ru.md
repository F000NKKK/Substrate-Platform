# Substrate native UI

[English](README.md) | **Русский** | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-ui-native.svg)](https://crates.io/crates/substrate-ui-native) [![docs.rs](https://docs.rs/substrate-ui-native/badge.svg)](https://docs.rs/substrate-ui-native)

Адаптер egui 0.37 для дизайн-системы Substrate: читает те же CSS-токены, что React, без WebView. Устанавливает тему один раз до первого кадра, дополняет шрифты локальными системными шрифтами без замены шрифтов хоста, не поставляет файлы шрифтов. На минимальном Linux требуется системный шрифт, например fonts-dejavu-core. Содержит виджеты, а не event loop и предметный workflow. Тесты взаимодействуют с настоящими egui frames, не с окном или GPU.

## Установка

```sh
cargo add substrate-ui-native@0.1.0
```

## Пример использования

```rust
use substrate_ui_native::{ButtonVariant, PlatformTheme, button, output_panel, progress};

fn draw(ui: &mut egui::Ui, theme: &PlatformTheme, lines: &[String]) -> bool {
    let run = ui.add(button(theme, "Run", ButtonVariant::Primary)).clicked();
    ui.add(progress(theme, Some(0.5), false));
    output_panel(ui, lines);
    run
}
```

Хост владеет журналом и решает, что делать при нажатии кнопки. Для подтверждения используйте `confirmation`. Тёмная палитра общая; попиксельное совпадение с Web UI не гарантируется. Проверки: `cargo test --locked -p substrate-ui-native`.

## Связи с крейтами

- Прямые зависимости рабочего пространства: Нет.
- Зависимости сборки: Нет.
- Зависимости разработки и тестов: Нет.
- Ссылаются манифесты крейтов: Нет.

## Лицензия

AGPL-3.0-only; см. [LICENSE](../../LICENSE).
