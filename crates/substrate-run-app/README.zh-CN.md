# substrate-run-app

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-run-app.svg)](https://crates.io/crates/substrate-run-app) [![docs.rs](https://docs.rs/substrate-run-app/badge.svg)](https://docs.rs/substrate-run-app)

运行用例：spawn 将 Task 的输出逐行送入 LogSink；workflow::run 顺序执行步骤，遇错停止并可取消。TaskHandle 和 workflow::Handle 支持轮询、等待和取消。ProcessLauncher 端口可在测试替换；真实进程和 TOML 由其他 crates 实现。

**层与上下文:** app · run

## 安装

```sh
cargo add substrate-run-app@0.1.0
```

## 使用示例

```rust
use substrate_run_app::LogSink;
use substrate_run_domain::Level;

let sink = LogSink::new();
sink.push(Level::Info, "hello");
assert_eq!(sink.drain().len(), 1);
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-run-domain`](../substrate-run-domain/README.zh-CN.md), [`substrate-lock`](../substrate-lock/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-dap-app`](../substrate-dap-app/README.zh-CN.md), [`substrate-lsp-app`](../substrate-lsp-app/README.zh-CN.md), [`substrate-run-process`](../substrate-run-process/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
