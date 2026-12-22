# substrate-framing

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-framing.svg)](https://crates.io/crates/substrate-framing) [![docs.rs](https://docs.rs/substrate-framing/badge.svg)](https://docs.rs/substrate-framing)

```sh
cargo add substrate-framing@0.1.0
```

The framing the Language Server and Debug Adapter protocols share: a
`Content-Length` header, a blank line, then that many bytes of JSON.

**Layer and context:** shared kernel · framing

- For: `write_frame` and `read_frame` over any `Write` and `BufRead`: a
  child's pipes, a socket.
- Not for: the protocols' messages and sessions (`substrate-lsp-app`,
  `substrate-dap-app`).

## Usage

```rust
use std::io::Cursor;

use serde_json::json;
use substrate_framing::{read_frame, write_frame};

let mut bytes = Vec::new();
write_frame(&mut bytes, &json!({ "method": "initialize" }))?;
let message = read_frame(&mut Cursor::new(bytes))?;
assert_eq!(message, Some(json!({ "method": "initialize" })));
# Ok::<(), std::io::Error>(())
```

## Depends on / used by

- Direct workspace dependencies: None.
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-dap-app`](../substrate-dap-app/README.md), [`substrate-lsp-app`](../substrate-lsp-app/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
