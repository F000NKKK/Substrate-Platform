# substrate-dap-domain

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-dap-domain.svg)](https://crates.io/crates/substrate-dap-domain) [![docs.rs](https://docs.rs/substrate-dap-domain/badge.svg)](https://docs.rs/substrate-dap-domain)

调试适配器领域模型：Adapters、Adapter、AdapterDefinition；ThreadId、FrameId、VariablesReference、Seq 标识符；Command、EvaluateContext、Debuggee 请求与上下文；Event 事件及 DapError 错误。参数和结果使用 JSON。不执行 I/O，也不使用 serde derive。协议通信和配置解析由其他 crates 实现。

**层与上下文:** domain · debug-adapter

## 安装

```sh
cargo add substrate-dap-domain@0.1.0
```

## 使用示例

```rust
use substrate_dap_domain::{Command, ThreadId};

assert_eq!(Command::from("stackTrace"), Command::StackTrace);
assert_eq!(Command::StepOut.to_string(), "stepOut");
assert_eq!(ThreadId(3).to_string(), "3");
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-dap-app`](../substrate-dap-app/README.zh-CN.md), [`substrate-dap-toml`](../substrate-dap-toml/README.zh-CN.md), [`substrate-host-contract`](../substrate-host-contract/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
