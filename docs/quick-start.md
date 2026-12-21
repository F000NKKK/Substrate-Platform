# Quick Start

English | [Русский](quick-start.ru.md) | [简体中文](quick-start.zh-CN.md)

## 1. Run a real process in Rust

Requirements: Rust 1.100, Cargo, and a standard system shell. Create a fresh binary crate:

```sh
cargo +1.100.0 new substrate-demo
cd substrate-demo
cargo add substrate-run-app@0.1.0 substrate-run-domain@0.1.0 substrate-run-process@0.1.0
```

Replace `src/main.rs` with:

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
cargo run
```

The example launches Cargo, streams the output to the console and checks the exit status. No IDE, Tauri or JavaScript is needed.

## 2. Add the source UI to a React product

Use Node.js 24 and React 19. Clone the tagged source beside the product:

```sh
git clone --branch v0.5.0 https://github.com/F000NKKK/Substrate-Platform.git
npm ci --prefix Substrate-Platform/ui
```

From your product's directory:

```sh
npm install ../Substrate-Platform/ui
```

The package is source-only; the product's bundler must compile TypeScript/TSX. Keep the checkout at the selected release tag. See [the shell example](../README.md#-ui-package) and [host contract](../crates/substrate-host-contract/README.md).

## 3. Connect the backend

Choose the relevant Cargo features of [tauri-plugin-substrate](../tauri-plugin/README.md) if using Tauri. Use the same command/event contract between native and UI code. A product supplies its own language-server and debugger configuration, not language-specific rules in the editor.

- [Context map](context-map.md)
- [Installer](installer.md)
- [Release notes](releases/0.5.0.md)
