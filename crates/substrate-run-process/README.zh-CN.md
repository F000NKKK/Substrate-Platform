# substrate-run-process

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-run-process.svg)](https://crates.io/crates/substrate-run-process) [![docs.rs](https://docs.rs/substrate-run-process/badge.svg)](https://docs.rs/substrate-run-process)

SystemLauncher 实现 ProcessLauncher：使用系统环境、每任务独立进程组及管道输出运行真实进程。kill_tree 终止进程及其子进程，包括语言服务器和调试器。run 上下文中唯一 unsafe 是 kill(2) 调用。运行编排属于 app。

**层与上下文:** infra · run

## 安装

```sh
cargo add substrate-run-process@0.1.0
```

## 使用示例

```rust
use substrate_run_app::{LogSink, spawn};
use substrate_run_domain::Task;
use substrate_run_process::SystemLauncher;

let handle = spawn(&SystemLauncher, &Task::new("true"), LogSink::new())?;
assert!(handle.wait().success);
# Ok::<(), std::io::Error>(())
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-process`](../substrate-process/README.zh-CN.md), [`substrate-run-app`](../substrate-run-app/README.zh-CN.md), [`substrate-run-domain`](../substrate-run-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-dap-app`](../substrate-dap-app/README.zh-CN.md), [`substrate-lsp-app`](../substrate-lsp-app/README.zh-CN.md), [`substrate-installer-process`](../substrate-installer-process/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
