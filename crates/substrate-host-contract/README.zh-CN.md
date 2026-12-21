# substrate-host-contract

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-host-contract.svg)](https://crates.io/crates/substrate-host-contract) [![docs.rs](https://docs.rs/substrate-host-contract/badge.svg)](https://docs.rs/substrate-host-contract)

宿主命令、事件名称和消息目录的唯一来源，并据此生成 TypeScript。权限、处理程序注册和 UI 契约均使用该目录。命令实现在 Tauri 插件及领域模块中；实际消息模板由各模块使用 substrate-message 定义。

**层与上下文:** interface · host-ui-contract

## 安装

```sh
cargo add substrate-host-contract@0.1.1
```

## 使用示例

```rust
use substrate_host_contract::commands::{SUBSTRATE, names};

assert!(names(SUBSTRATE).contains(&"git_status"));
```

```sh
cargo run -p substrate-host-contract --all-features --bin substrate-messages
```

## Crate 依赖关系

直接工作区依赖：[`substrate-dap-domain`](../substrate-dap-domain/README.zh-CN.md), [`substrate-git-domain`](../substrate-git-domain/README.zh-CN.md), [`substrate-lsp-domain`](../substrate-lsp-domain/README.zh-CN.md), [`substrate-message`](../substrate-message/README.zh-CN.md), [`substrate-process`](../substrate-process/README.zh-CN.md), [`substrate-project-domain`](../substrate-project-domain/README.zh-CN.md), [`substrate-search-domain`](../substrate-search-domain/README.zh-CN.md), [`substrate-state-json`](../substrate-state-json/README.zh-CN.md), [`substrate-terminal-domain`](../substrate-terminal-domain/README.zh-CN.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.zh-CN.md), [`substrate-workspace-fs`](../substrate-workspace-fs/README.zh-CN.md).

工作区内使用方：[`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
