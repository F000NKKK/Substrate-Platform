# substrate-terminal-pty

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-terminal-pty.svg)](https://crates.io/crates/substrate-terminal-pty) [![docs.rs](https://docs.rs/substrate-terminal-pty/badge.svg)](https://docs.rs/substrate-terminal-pty)

通过 portable-pty 使用跨平台真实 PTY（Windows、Linux、macOS）。PortablePty 启动 shell，SystemShells 查找 PATH 中安装的 shell，default_shell 确定用户的默认 shell。进程使用系统环境而非 AppImage 环境。会话用例位于 app。

**层与上下文:** infra · terminal

## 安装

```sh
cargo add substrate-terminal-pty@0.1.1
```

## 使用示例

```rust
use substrate_terminal_app::ports::ShellProbe;
use substrate_terminal_pty::SystemShells;

assert!(!SystemShells.default_shell().is_empty());
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-process`](../substrate-process/README.zh-CN.md), [`substrate-terminal-app`](../substrate-terminal-app/README.zh-CN.md), [`substrate-terminal-domain`](../substrate-terminal-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
