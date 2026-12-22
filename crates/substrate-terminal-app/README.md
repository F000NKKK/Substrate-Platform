# substrate-terminal-app

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-terminal-app.svg)](https://crates.io/crates/substrate-terminal-app) [![docs.rs](https://docs.rs/substrate-terminal-app/badge.svg)](https://docs.rs/substrate-terminal-app)

```sh
cargo add substrate-terminal-app@0.1.0
```

A terminal's use cases: `spawn_utf8` starts a shell session whose output
arrives as text, `detect_shells` lists the shells a machine has. The ports
(`PtyOpener`, `Session`, `ShellProbe`) are what a pty adapter implements.

**Layer and context:** app · terminal

- For: the session's life as a host drives it: start, write, resize, kill.
- Not for: the vocabulary (`substrate-terminal-domain`) or the real pty
  (`substrate-terminal-pty`).

## Usage

```rust
use substrate_terminal_app::detect_shells;
use substrate_terminal_app::ports::ShellProbe;

struct Machine;

impl ShellProbe for Machine {
    fn is_installed(&self, program: &str) -> bool {
        program == "bash"
    }

    fn default_shell(&self) -> String {
        "/bin/sh".to_string()
    }
}

let shells = detect_shells(&Machine);
assert!(!shells.is_empty());
```

## Depends on / used by

- Direct workspace dependencies: [`substrate-lock`](../substrate-lock/README.md), [`substrate-terminal-domain`](../substrate-terminal-domain/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-terminal-pty`](../substrate-terminal-pty/README.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
