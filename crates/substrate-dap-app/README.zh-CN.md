# substrate-dap-app

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-dap-app.svg)](https://crates.io/crates/substrate-dap-app) [![docs.rs](https://docs.rs/substrate-dap-app/badge.svg)](https://docs.rs/substrate-dap-app)

运行中的 Debug Adapter Protocol 客户端：按序列号匹配请求和响应，解码并转发事件，拒绝适配器主动请求，并通过 disconnect 结束会话。wire 模块的 EventDto/decode_event 为协议和 UI 提供公共事件结构。参数与结果保留 JSON 格式，通过 ServiceLauncher 启动适配器，日志进入 LogSink。适配器定义和 TOML 解析分别属于 substrate-dap-domain 和 substrate-dap-toml。

**层与上下文:** app · debug-adapter

## 安装

```sh
cargo add substrate-dap-app@0.1.0
```

## 使用示例

```rust
use substrate_dap_app::Client;

// Over any pair of streams: here, a pipe that nothing answers on.
let (input, _adapter_end) = std::io::pipe()?;
let (_client_end, output) = std::io::pipe()?;
let client = Client::connect("fake-dap", input, output, |_event| {});
assert_eq!(client.name(), "fake-dap");
# Ok::<(), std::io::Error>(())
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-dap-domain`](../substrate-dap-domain/README.zh-CN.md), [`substrate-framing`](../substrate-framing/README.zh-CN.md), [`substrate-lock`](../substrate-lock/README.zh-CN.md), [`substrate-run-app`](../substrate-run-app/README.zh-CN.md), [`substrate-run-domain`](../substrate-run-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： [`substrate-message`](../substrate-message/README.zh-CN.md), [`substrate-process`](../substrate-process/README.zh-CN.md), [`substrate-run-process`](../substrate-run-process/README.zh-CN.md).
- 引用此 crate 的工作区清单： [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
