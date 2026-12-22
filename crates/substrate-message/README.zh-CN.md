# substrate-message

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-message.svg)](https://crates.io/crates/substrate-message) [![docs.rs](https://docs.rs/substrate-message/badge.svg)](https://docs.rs/substrate-message)

用户消息的共享核心：Message 包含带 {name} 占位符的英语模板及参数值；messages! 宏声明模块模板。UI 使用英语键进行翻译。错误类型归各上下文所有，并在接口边界转换为 Message；TypeScript 副本由 host-contract 生成。

**层与上下文:** shared kernel · message

## 安装

```sh
cargo add substrate-message@0.1.0
```

## 使用示例

```rust
use substrate_message::Message;

let message = Message::new("{path} already exists").arg("path", "/a");
assert_eq!(message.to_string(), "/a already exists");
assert_eq!(Message::verbatim("raw").to_string(), "raw");
```

## Crate 依赖关系

- 直接工作区依赖： 无。
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-dap-app`](../substrate-dap-app/README.zh-CN.md), [`substrate-dap-domain`](../substrate-dap-domain/README.zh-CN.md), [`substrate-git-app`](../substrate-git-app/README.zh-CN.md), [`substrate-dap-toml`](../substrate-dap-toml/README.zh-CN.md), [`substrate-host-contract`](../substrate-host-contract/README.zh-CN.md), [`substrate-git-domain`](../substrate-git-domain/README.zh-CN.md), [`substrate-git-gitcli`](../substrate-git-gitcli/README.zh-CN.md), [`substrate-lsp-app`](../substrate-lsp-app/README.zh-CN.md), [`substrate-lsp-domain`](../substrate-lsp-domain/README.zh-CN.md), [`substrate-lsp-toml`](../substrate-lsp-toml/README.zh-CN.md), [`substrate-project-domain`](../substrate-project-domain/README.zh-CN.md), [`substrate-process`](../substrate-process/README.zh-CN.md), [`substrate-project-app`](../substrate-project-app/README.zh-CN.md), [`substrate-project-toml`](../substrate-project-toml/README.zh-CN.md), [`substrate-search-app`](../substrate-search-app/README.zh-CN.md), [`substrate-search-domain`](../substrate-search-domain/README.zh-CN.md), [`substrate-search-ignore`](../substrate-search-ignore/README.zh-CN.md), [`substrate-state-json`](../substrate-state-json/README.zh-CN.md), [`substrate-terminal-domain`](../substrate-terminal-domain/README.zh-CN.md), [`substrate-workspace-fs`](../substrate-workspace-fs/README.zh-CN.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
