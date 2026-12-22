# substrate-lsp-app

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-lsp-app.svg)](https://crates.io/crates/substrate-lsp-app) [![docs.rs](https://docs.rs/substrate-lsp-app/badge.svg)](https://docs.rs/substrate-lsp-app)

LSP 客户端按 ID 匹配请求和响应，双向传递通知，响应服务器请求，包括 semantic tokens、CodeLens 与 inlay hints 刷新。管理 didOpen/didChange/didClose 及 initialize…exit。调用方在初始化时明确支持的客户端命令，通过 experimental capability 告知服务器。参数和结果保持 JSON；使用 ServiceLauncher 启动服务，LogSink 接收日志。

**层与上下文:** app · language-server

## 安装

此处版本为 0.7 候选源码版本。发布前使用同一 checkout 的 path 依赖；`cargo add` 命令用于版本发布后。

```sh
cargo add substrate-lsp-app@0.5.0
```

## 使用示例

```rust
use substrate_lsp_app::Client;

// Over any pair of streams: here, a pipe that nothing answers on.
let (input, _server_end) = std::io::pipe()?;
let (_client_end, output) = std::io::pipe()?;
let client = Client::connect("fake-ls", input, output, |_notification| {});
assert_eq!(client.name(), "fake-ls");
# Ok::<(), std::io::Error>(())
```

## 0.7.0 候选源码

0.7 候选源码中 `Client::initialize_with_features` 接受 `ClientFeatures`（语义标记、支持的客户端命令、资源创建）。旧 `initialize` 仍仅声明文本编辑。只有宿主能安全验证和应用时才启用资源创建。客户端声明折叠、格式化、code action/resolve 和导航，产品依服务器返回的能力启用。实际 rust-analyzer 测试与模拟流测试独立。

## Crate 依赖关系

- 直接工作区依赖： [`substrate-framing`](../substrate-framing/README.zh-CN.md), [`substrate-lock`](../substrate-lock/README.zh-CN.md), [`substrate-lsp-domain`](../substrate-lsp-domain/README.zh-CN.md), [`substrate-run-app`](../substrate-run-app/README.zh-CN.md), [`substrate-run-domain`](../substrate-run-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： [`substrate-message`](../substrate-message/README.zh-CN.md), [`substrate-run-process`](../substrate-run-process/README.zh-CN.md).
- 引用此 crate 的工作区清单： [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
