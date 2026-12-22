# substrate-dap-domain

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-dap-domain.svg)](https://crates.io/crates/substrate-dap-domain) [![docs.rs](https://docs.rs/substrate-dap-domain/badge.svg)](https://docs.rs/substrate-dap-domain)

```sh
cargo add substrate-dap-domain@0.1.0
```

Debug adapters' vocabulary: the adapters a product knows (`Adapters`,
`Adapter`, `AdapterDefinition`), the ids the protocol numbers things by
(`ThreadId`, `FrameId`, `VariablesReference`, `Seq`), the requests (`Command`,
`EvaluateContext`, `Debuggee`), what an adapter says unasked (`Event`) and why
talking to one fails (`DapError`). Arguments and results stay JSON values. No
I/O, no serde derives.

**Layer and context:** domain · debug-adapter

- For: describing adapters and the debug session's vocabulary.
- Not for: speaking the protocol (`substrate-dap-app`) or reading the
  product's adapter list (`substrate-dap-toml`).

## Usage

```rust
use substrate_dap_domain::{Command, ThreadId};

assert_eq!(Command::from("stackTrace"), Command::StackTrace);
assert_eq!(Command::StepOut.to_string(), "stepOut");
assert_eq!(ThreadId(3).to_string(), "3");
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-message`](../substrate-message/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-dap-app`](../substrate-dap-app/README.md), [`substrate-dap-toml`](../substrate-dap-toml/README.md), [`substrate-host-contract`](../substrate-host-contract/README.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
