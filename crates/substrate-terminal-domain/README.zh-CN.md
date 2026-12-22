# substrate-terminal-domain

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-terminal-domain.svg)](https://crates.io/crates/substrate-terminal-domain) [![docs.rs](https://docs.rs/substrate-terminal-domain/badge.svg)](https://docs.rs/substrate-terminal-domain)

终端类型：TerminalSize、Shell、SessionOptions、TerminalError；Utf8Chunker 在流式解码时保持 UTF-8 字符完整，即使字符跨多次读取。无 I/O 和 serde；PTY 打开及 shell 探测由 app/pty 实现。

**层与上下文:** domain · terminal

## 安装

```sh
cargo add substrate-terminal-domain@0.1.0
```

## 使用示例

```rust
use substrate_terminal_domain::Utf8Chunker;

let bytes = "héllo".as_bytes();
let mut chunker = Utf8Chunker::new();
let mut text = chunker.push(&bytes[..2]);
text.push_str(&chunker.push(&bytes[2..]));
assert_eq!(text, "héllo");
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-host-contract`](../substrate-host-contract/README.zh-CN.md), [`substrate-terminal-pty`](../substrate-terminal-pty/README.zh-CN.md), [`substrate-terminal-app`](../substrate-terminal-app/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
