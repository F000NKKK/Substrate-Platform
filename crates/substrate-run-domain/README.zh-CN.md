# substrate-run-domain

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-run-domain.svg)](https://crates.io/crates/substrate-run-domain) [![docs.rs](https://docs.rs/substrate-run-domain/badge.svg)](https://docs.rs/substrate-run-domain)

运行类型：Task、TaskExit、Level、LogLine；带 ${VAR} 替换的命名多步骤 workflow（File、Definition、Step、Outcome）。纯数据和规则，不包含进程、线程或 serde。执行和 workflow 解析在 app/process/toml。

**层与上下文:** domain · run

## 安装

```sh
cargo add substrate-run-domain@0.1.0
```

## 使用示例

```rust
use substrate_run_domain::Task;

let task = Task::new("cargo").arg("build").cwd("/work");
assert_eq!(task.command_line(), "$ cargo build");
```

## Crate 依赖关系

- 直接工作区依赖： 无。
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-dap-app`](../substrate-dap-app/README.zh-CN.md), [`substrate-lsp-app`](../substrate-lsp-app/README.zh-CN.md), [`substrate-run-app`](../substrate-run-app/README.zh-CN.md), [`substrate-run-process`](../substrate-run-process/README.zh-CN.md), [`substrate-run-toml`](../substrate-run-toml/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
