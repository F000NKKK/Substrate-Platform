# substrate-process

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-process.svg)](https://crates.io/crates/substrate-process) [![docs.rs](https://docs.rs/substrate-process/badge.svg)](https://docs.rs/substrate-process)

使用系统环境启动程序并清理 AppImage 运行时变量：command、start。使用系统应用打开链接和路径（open_link、open_path、reveal），返回 ProcessError。逐行输出应使用 substrate-run-app 和 substrate-run-process。

**层与上下文:** infra · process

## 安装

```sh
cargo add substrate-process@0.1.0
```

## 使用示例

```rust
let mut ls = substrate_process::command("ls");
ls.arg("-l");
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-dap-app`](../substrate-dap-app/README.zh-CN.md), [`substrate-host-contract`](../substrate-host-contract/README.zh-CN.md), [`substrate-git-gitcli`](../substrate-git-gitcli/README.zh-CN.md), [`substrate-installer-process`](../substrate-installer-process/README.zh-CN.md), [`substrate-run-process`](../substrate-run-process/README.zh-CN.md), [`substrate-terminal-pty`](../substrate-terminal-pty/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
