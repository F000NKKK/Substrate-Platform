# substrate-terminal-pty

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-terminal-pty.svg)](https://crates.io/crates/substrate-terminal-pty) [![docs.rs](https://docs.rs/substrate-terminal-pty/badge.svg)](https://docs.rs/substrate-terminal-pty)

```sh
cargo add substrate-terminal-pty@0.1.1
```

A terminal on a real, cross-platform pty (Windows, Linux, macOS) through
`portable-pty`: `PortablePty` starts the shell, `SystemShells` finds the
installed ones on the `PATH`, `default_shell` names the user's own.

**Layer and context:** infra · terminal

- For: the real implementations of `substrate-terminal-app`'s ports. The shell
  starts with the system's own environment, not an `AppImage`'s.
- Not for: the session's use cases (`substrate-terminal-app`).

## Usage

```rust
use substrate_terminal_app::ports::ShellProbe;
use substrate_terminal_pty::SystemShells;

assert!(!SystemShells.default_shell().is_empty());
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-process`](../substrate-process/README.md), [`substrate-terminal-app`](../substrate-terminal-app/README.md), [`substrate-terminal-domain`](../substrate-terminal-domain/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
