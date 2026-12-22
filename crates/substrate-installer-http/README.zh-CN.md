# substrate-installer-http

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-installer-http.svg)](https://crates.io/crates/substrate-installer-http) [![docs.rs](https://docs.rs/substrate-installer-http/badge.svg)](https://docs.rs/substrate-installer-http)

基于 ureq/rustls 的 HTTP 适配器。HttpReleaseSource 读取 GitHub releases、标签归档、crates.io 版本和 rustup 目标，排除草稿及 yanked 版本，并记录大小和 SHA-256。HttpDownloader 写入 .part，通过 Range 恢复、验证 SHA-256 后重命名，报告进度并遵循 CancelToken。HttpClient 管理可选 GitHub token 和 ETag 缓存，可在限流时使用缓存。凭证获取、解压和安装不属于此 crate。

**层与上下文:** infra · installer

## 安装

```sh
cargo add substrate-installer-http@0.1.3
```

## 使用示例

```rust
use substrate_installer_http::{ClientConfig, HttpClient, HttpDownloader, HttpReleaseSource};

let client = HttpClient::new(ClientConfig::new("my-installer/1.0").with_cache_dir("/tmp/http"));
let releases = HttpReleaseSource::new(client.clone());
let downloader = HttpDownloader::new(client);
# let _ = (releases, downloader);
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-installer-app`](../substrate-installer-app/README.zh-CN.md), [`substrate-installer-domain`](../substrate-installer-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： 无。

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
