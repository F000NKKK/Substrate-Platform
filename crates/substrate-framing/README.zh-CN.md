# substrate-framing

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-framing.svg)](https://crates.io/crates/substrate-framing) [![docs.rs](https://docs.rs/substrate-framing/badge.svg)](https://docs.rs/substrate-framing)

LSP 和 DAP 的公共消息分帧：Content-Length 头、空行，然后是指定字节数的 JSON。write_frame 和 read_frame 支持任意 Write 与 BufRead，例如子进程管道或套接字。不解释消息内容，也不管理协议会话。

**层与上下文:** shared kernel · framing

## 安装

```sh
cargo add substrate-framing@0.1.0
```

## 使用示例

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

## Crate 依赖关系

- 直接工作区依赖： 无。
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-dap-app`](../substrate-dap-app/README.zh-CN.md), [`substrate-lsp-app`](../substrate-lsp-app/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
