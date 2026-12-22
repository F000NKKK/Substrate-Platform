# substrate-host-contract

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-host-contract.svg)](https://crates.io/crates/substrate-host-contract) [![docs.rs](https://docs.rs/substrate-host-contract/badge.svg)](https://docs.rs/substrate-host-contract)

宿主命令、事件名称和消息目录的唯一来源，并据此生成 TypeScript。权限、处理程序注册和 UI 契约均使用该目录。命令实现在 Tauri 插件及领域模块中；实际消息模板由各模块使用 substrate-message 定义。

**层与上下文:** interface · host-ui-contract

## 安装

此处版本为 0.7 候选源码版本。发布前使用同一 checkout 的 path 依赖；`cargo add` 命令用于版本发布后。

```sh
cargo add substrate-host-contract@0.1.4
```

## 使用示例

```rust
use substrate_host_contract::commands::{SUBSTRATE, names};

assert!(names(SUBSTRATE).contains(&"git_status"));
```

```sh
cargo run -p substrate-host-contract --all-features --bin substrate-messages
```

## 0.7.0 候选源码

候选版 `fs` 组包含用于审查后独占创建的 `file_create_workspace`。改变命令时同时生成 TypeScript 契约及权限；UI 不应假定旧宿主支持资源创建。能力在 LSP 初始化时协商。

## Crate 依赖关系

- 直接工作区依赖： [`substrate-dap-domain`](../substrate-dap-domain/README.zh-CN.md)（可选）, [`substrate-git-domain`](../substrate-git-domain/README.zh-CN.md)（可选）, [`substrate-lsp-domain`](../substrate-lsp-domain/README.zh-CN.md)（可选）, [`substrate-search-domain`](../substrate-search-domain/README.zh-CN.md)（可选）, [`substrate-terminal-domain`](../substrate-terminal-domain/README.zh-CN.md)（可选）, [`substrate-workspace-fs`](../substrate-workspace-fs/README.zh-CN.md)（可选）, [`substrate-message`](../substrate-message/README.zh-CN.md), [`substrate-process`](../substrate-process/README.zh-CN.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.zh-CN.md), [`substrate-project-domain`](../substrate-project-domain/README.zh-CN.md)（可选）, [`substrate-state-json`](../substrate-state-json/README.zh-CN.md)（可选）.
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
