# substrate-run-app

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-run-app.svg)](https://crates.io/crates/substrate-run-app) [![docs.rs](https://docs.rs/substrate-run-app/badge.svg)](https://docs.rs/substrate-run-app)

```sh
cargo add substrate-run-app@0.1.0
```

Running tools' use cases: `spawn` a task with its output streamed line by line
into a `LogSink`, `workflow::run` a named flow step by step (stopping at the
first failure, cancellable), and the port that starts processes
(`ports::ProcessLauncher`). Handles (`TaskHandle`, `workflow::Handle`) poll, wait and
cancel.

**Layer and context:** app · run

- For: orchestrating a run over any `ProcessLauncher`; tested with a fake one.
- Not for: starting real processes (`substrate-run-process`) or reading
  workflow files (`substrate-run-toml`).

## Usage

```rust
use substrate_run_app::LogSink;
use substrate_run_domain::Level;

let sink = LogSink::new();
sink.push(Level::Info, "hello");
assert_eq!(sink.drain().len(), 1);
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-run-domain`](../substrate-run-domain/README.md), [`substrate-lock`](../substrate-lock/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-dap-app`](../substrate-dap-app/README.md), [`substrate-lsp-app`](../substrate-lsp-app/README.md), [`substrate-run-process`](../substrate-run-process/README.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
