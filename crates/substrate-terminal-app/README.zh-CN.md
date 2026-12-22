# substrate-terminal-app

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-terminal-app.svg)](https://crates.io/crates/substrate-terminal-app) [![docs.rs](https://docs.rs/substrate-terminal-app/badge.svg)](https://docs.rs/substrate-terminal-app)

spawn_utf8 启动终端会话并输出文本；detect_shells 列出可用 shell。PtyOpener、Session、ShellProbe 是适配器端口。管理启动、写入、调整大小和终止。类型与实际 PTY 分别在 domain/pty。

**层与上下文:** app · terminal

## 安装

```sh
cargo add substrate-terminal-app@0.1.0
```

## 使用示例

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

## Crate 依赖关系

- 直接工作区依赖： [`substrate-lock`](../substrate-lock/README.zh-CN.md), [`substrate-terminal-domain`](../substrate-terminal-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-terminal-pty`](../substrate-terminal-pty/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
