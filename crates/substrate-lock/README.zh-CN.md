# substrate-lock

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-lock.svg)](https://crates.io/crates/substrate-lock) [![docs.rs](https://docs.rs/substrate-lock/badge.svg)](https://docs.rs/substrate-lock)

Locked 和 ReadWrite 在持锁线程 panic 后仍提供 Mutex/RwLock 的 guard。适用于回调失败后仍需继续工作的日志和注册表。若 panic 可能留下不完整数据，应使用常规 lock() 并自行处理结果。

**层与上下文:** shared kernel · lock

## 安装

```sh
cargo add substrate-lock@0.1.1
```

## 使用示例

```rust
use std::sync::Mutex;

use substrate_lock::Locked;

let counter = Mutex::new(1);
*counter.locked() += 1;
assert_eq!(*counter.locked(), 2);
assert_eq!(*counter.try_locked().unwrap(), 2);
```

## Crate 依赖关系

- 直接工作区依赖： 无。
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-dap-app`](../substrate-dap-app/README.zh-CN.md), [`substrate-installer-data`](../substrate-installer-data/README.zh-CN.md), [`substrate-lsp-app`](../substrate-lsp-app/README.zh-CN.md), [`substrate-run-app`](../substrate-run-app/README.zh-CN.md), [`substrate-terminal-app`](../substrate-terminal-app/README.zh-CN.md), [`substrate-workspace-fs`](../substrate-workspace-fs/README.zh-CN.md), [`substrate-workspace-app`](../substrate-workspace-app/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
