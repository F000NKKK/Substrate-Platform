# substrate-installer-app

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-installer-app.svg)](https://crates.io/crates/substrate-installer-app) [![docs.rs](https://docs.rs/substrate-installer-app/badge.svg)](https://docs.rs/substrate-installer-app)

安装引擎：listing 查询兼容的已发布版本；plans 生成选择、安装、更新、卸载计划，检查冲突和已安装组件。Installer::apply 支持边下载边安装或全部下载后安装，更新存储并报告事件。CancelToken 负责暂停、恢复和取消。外部操作经 ReleaseSource、Downloader、Unpacker、InstalledStore、ToolRunner、InstallLayout、InstallFiles、ProductInstaller、SystemDetector 及 EventSink 端口，测试使用替代实现。

**层与上下文:** app · installer

## 安装

```sh
cargo add substrate-installer-app@0.1.3
```

## 使用示例

```rust
use substrate_installer_app::control::CancelToken;

let token = CancelToken::new();
token.pause();
token.cancel(); // a paused operation wakes up and stops
assert!(token.check().is_err());
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-installer-domain`](../substrate-installer-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-installer-data`](../substrate-installer-data/README.zh-CN.md), [`substrate-installer-archive`](../substrate-installer-archive/README.zh-CN.md), [`substrate-installer-fs`](../substrate-installer-fs/README.zh-CN.md), [`substrate-installer-http`](../substrate-installer-http/README.zh-CN.md), [`substrate-installer-process`](../substrate-installer-process/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
