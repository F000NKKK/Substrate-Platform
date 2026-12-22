# substrate-run-domain

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-run-domain.svg)](https://crates.io/crates/substrate-run-domain) [![docs.rs](https://docs.rs/substrate-run-domain/badge.svg)](https://docs.rs/substrate-run-domain)

```sh
cargo add substrate-run-domain@0.1.0
```

Running tools' vocabulary: the `Task` to run, how it ended (`TaskExit`), the
log's `Level` and `LogLine`, and named multi-step `workflow`s (`File`,
`Definition`, `Step`, `Outcome`) with their `${VAR}` substitution. Pure data and
rules: no processes, no threads, no serde.

**Layer and context:** domain · run

- For: describing what to run and what happened.
- Not for: starting processes or streaming their output (`substrate-run-app`
  over `substrate-run-process`) and reading workflow files
  (`substrate-run-toml`).

## Usage

```rust
use substrate_run_domain::Task;

let task = Task::new("cargo").arg("build").cwd("/work");
assert_eq!(task.command_line(), "$ cargo build");
```

## Depends on / used by

- Direct workspace dependencies: None.
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-dap-app`](../substrate-dap-app/README.md), [`substrate-lsp-app`](../substrate-lsp-app/README.md), [`substrate-run-app`](../substrate-run-app/README.md), [`substrate-run-process`](../substrate-run-process/README.md), [`substrate-run-toml`](../substrate-run-toml/README.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
