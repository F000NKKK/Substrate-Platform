# Быстрый старт

[English](quick-start.md) | Русский | [简体中文](quick-start.zh-CN.md)

## 1. Запуск реального процесса на Rust

Требования: Rust 1.100, Cargo и стандартная системная оболочка. Создайте новый бинарный крейт:

```sh
cargo +1.100.0 new substrate-demo
cd substrate-demo
cargo +1.100.0 add substrate-run-app@0.1.0 substrate-run-domain@0.1.0 substrate-run-process@0.1.0
```

Замените `src/main.rs`:

```rust
use substrate_run_app::{LogSink, spawn};
use substrate_run_domain::Task;
use substrate_run_process::SystemLauncher;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let sink = LogSink::new();
    sink.on_push(|line| println!("{:?}: {}", line.level, line.text));

    let mut task = Task::new("cargo").arg("--version");
    task = task.cwd(std::env::current_dir()?);
    let exit = spawn(&SystemLauncher, &task, sink)?.wait();
    assert!(exit.success, "Cargo failed: {:?}", exit.code);
    Ok(())
}
```

```sh
cargo +1.100.0 run
```

Пример запускает Cargo, выводит его сообщения в консоль и проверяет код завершения. IDE, Tauri и JavaScript не требуются.

## 2. Подключение UI к React-продукту

Используйте Node.js 24 и React 19. Клонируйте исходники с тегом выпуска рядом с продуктом:

```sh
git clone --branch v0.6.0 https://github.com/F000NKKK/Substrate-Platform.git
npm ci --prefix Substrate-Platform/ui
```

Из каталога продукта:

```sh
npm install ../Substrate-Platform/ui
```

UI поставляется исходниками: сборщик продукта должен компилировать TypeScript/TSX. Оставляйте checkout на выбранном теге релиза. См. [пример оболочки](../README.ru.md#-ui-пакет) и [контракт хоста](../crates/substrate-host-contract/README.md).

## 3. Подключение бэкенда

Если используется Tauri, включите необходимые Cargo features [tauri-plugin-substrate](../tauri-plugin/README.md). Используйте единый контракт команд и событий для нативной части и UI. Продукт задаёт конфигурацию языковых серверов и отладчиков, но не специальные правила конкретных языков в редакторе.

Для Tauri 2 укажите опубликованный плагин и необходимые features в `src-tauri/Cargo.toml`:

```toml
[dependencies]
tauri-plugin-substrate = { version = "0.4.0", features = ["fs", "lsp", "state"] }
```

Зарегистрируйте `.plugin(tauri_plugin_substrate::init())` в Tauri Builder либо `init_with(Options)` для каталога продукта. Добавьте `substrate:default` в capability нужного окна. UI и плагин должны соответствовать одному выпуску; неопубликованные функции проверяйте на одной ревизии исходников с path-зависимостями, не смешивая новый UI и старый плагин. См. [Языковая поддержка и интеграция](editor-intelligence.ru.md).

- [Карта контекстов](context-map.ru.md)
- [Установщик](installer.ru.md)
- [Заметки о выпуске](releases/0.6.0.ru.md)

- [Заметки о кандидате 0.7.0](releases/0.7.0.ru.md)
