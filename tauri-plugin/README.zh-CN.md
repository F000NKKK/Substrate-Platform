# tauri-plugin-substrate

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/tauri-plugin-substrate.svg)](https://crates.io/crates/tauri-plugin-substrate) [![docs.rs](https://docs.rs/tauri-plugin-substrate/badge.svg)](https://docs.rs/tauri-plugin-substrate)

Tauri 宿主插件：统一的工作区、链接、Git、终端、LSP 和 DAP UI 命令。组合根构造 workspace、text views、WriteLock 及注册表，注册命令并将类型化错误转换为 Message。业务用例在 app 和适配器；命令、事件和权限契约属于 substrate-host-contract。

**层与上下文:** interface · host-ui-contract

## 安装

此处版本为 0.7 候选源码版本。发布前使用同一 checkout 的 path 依赖；`cargo add` 命令用于版本发布后。

```sh
cargo add tauri-plugin-substrate@0.5.0
```

## 使用示例

```rust
let builder = tauri::Builder::default().plugin(tauri_plugin_substrate::init());
# let _ = builder;
```

在应用 capabilities 中授予 `substrate:default`。`init_with(Options)` 接收产品的语言、调试适配器及文本视图。Features：`dap`、`fs`、`git`、`lsp`、`search`、`state`、`terminal`。

## 0.7.0 候选源码

0.7 候选版若允许审查后的代码操作创建文件，应同时启用 `lsp` 和 `fs`。原生 `file_create_workspace` 检查工作区边界及规范父路径，独占创建一个文件。UI 和插件须协商支持；混用源码与旧发布不自动支持。见[集成指南](../docs/editor-intelligence.zh-CN.md)。

## Crate 依赖关系

- 直接工作区依赖： [`substrate-dap-app`](../crates/substrate-dap-app/README.zh-CN.md)（可选）, [`substrate-dap-domain`](../crates/substrate-dap-domain/README.zh-CN.md)（可选）, [`substrate-git-app`](../crates/substrate-git-app/README.zh-CN.md)（可选）, [`substrate-git-domain`](../crates/substrate-git-domain/README.zh-CN.md)（可选）, [`substrate-git-gitcli`](../crates/substrate-git-gitcli/README.zh-CN.md)（可选）, [`substrate-lsp-app`](../crates/substrate-lsp-app/README.zh-CN.md)（可选）, [`substrate-lsp-domain`](../crates/substrate-lsp-domain/README.zh-CN.md)（可选）, [`substrate-search-app`](../crates/substrate-search-app/README.zh-CN.md)（可选）, [`substrate-search-domain`](../crates/substrate-search-domain/README.zh-CN.md)（可选）, [`substrate-search-ignore`](../crates/substrate-search-ignore/README.zh-CN.md)（可选）, [`substrate-terminal-app`](../crates/substrate-terminal-app/README.zh-CN.md)（可选）, [`substrate-terminal-domain`](../crates/substrate-terminal-domain/README.zh-CN.md)（可选）, [`substrate-terminal-pty`](../crates/substrate-terminal-pty/README.zh-CN.md)（可选）, [`substrate-host-contract`](../crates/substrate-host-contract/README.zh-CN.md), [`substrate-lock`](../crates/substrate-lock/README.zh-CN.md), [`substrate-message`](../crates/substrate-message/README.zh-CN.md), [`substrate-process`](../crates/substrate-process/README.zh-CN.md), [`substrate-run-app`](../crates/substrate-run-app/README.zh-CN.md)（可选）, [`substrate-run-domain`](../crates/substrate-run-domain/README.zh-CN.md)（可选）, [`substrate-run-process`](../crates/substrate-run-process/README.zh-CN.md)（可选）, [`substrate-workspace-app`](../crates/substrate-workspace-app/README.zh-CN.md), [`substrate-workspace-domain`](../crates/substrate-workspace-domain/README.zh-CN.md), [`substrate-workspace-fs`](../crates/substrate-workspace-fs/README.zh-CN.md), [`substrate-state-json`](../crates/substrate-state-json/README.zh-CN.md)（可选）.
- 构建时工作区依赖： [`substrate-host-contract`](../crates/substrate-host-contract/README.zh-CN.md).
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： 无。

## 许可证

AGPL-3.0-only；参见 [LICENSE](../LICENSE).
