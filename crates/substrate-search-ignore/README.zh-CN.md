# substrate-search-ignore

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-search-ignore.svg)](https://crates.io/crates/substrate-search-ignore) [![docs.rs](https://docs.rs/substrate-search-ignore/badge.svg)](https://docs.rs/substrate-search-ignore)

IgnoreWalker 使用 ignore 实现遵循 .gitignore 的 FileWalker。DiskDocuments 实现 DocumentSource：检查大小及二进制文件，通过产品提供的 TextViews 读取和写入。匹配逻辑仍在 domain/app。

**层与上下文:** infra · search

## 安装

```sh
cargo add substrate-search-ignore@0.1.1
```

## 使用示例

```rust
use substrate_workspace_domain::TextViews;
use substrate_search_ignore::{DiskDocuments, IgnoreWalker};

let (_walker, _documents) = (IgnoreWalker, DiskDocuments::new(TextViews::default()));
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-workspace-domain`](../substrate-workspace-domain/README.zh-CN.md), [`substrate-search-app`](../substrate-search-app/README.zh-CN.md), [`substrate-search-domain`](../substrate-search-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 引用此 crate 的工作区清单： [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
