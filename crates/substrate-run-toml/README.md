# substrate-run-toml

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-run-toml.svg)](https://crates.io/crates/substrate-run-toml) [![docs.rs](https://docs.rs/substrate-run-toml/badge.svg)](https://docs.rs/substrate-run-toml)

```sh
cargo add substrate-run-toml@0.1.0
```

Reading a workflow file (TOML) into `substrate-run-domain`'s workflows. The
file format lives here, in private serde mirrors of the domain types; the
domain carries no serde.

**Layer and context:** infra · run

- For: `parse_workflow`, and the `FileError` of text that is not a workflow file.
- Not for: running workflows (`substrate-run-app`).

## Usage

```rust
let file = substrate_run_toml::parse_workflow(
    "[workflow.ci]\nsteps = [{ run = \"cargo\", args = [\"test\"] }]",
)?;
assert!(file.workflow.contains_key("ci"));
# Ok::<(), substrate_run_toml::FileError>(())
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-run-domain`](../substrate-run-domain/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: None.

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
