# substrate-search-app

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-search-app.svg)](https://crates.io/crates/substrate-search-app) [![docs.rs](https://docs.rs/substrate-search-app/badge.svg)](https://docs.rs/substrate-search-app)

查找和替换用例：find、replace、files_containing 规划文件，以打开文档的缓冲区替代磁盘版本，匹配并逐文件报告。FileWalker 和 DocumentSource 为遍历和读取端口；磁盘实现位于 substrate-search-ignore，查询及 matcher 位于 domain。

**层与上下文:** app · search

## 安装

```sh
cargo add substrate-search-app@0.1.0
```

## 使用示例

```rust
use substrate_search_app::DEFAULT_MAX_LINES;

assert!(DEFAULT_MAX_LINES > 0);
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-message`](../substrate-message/README.zh-CN.md), [`substrate-search-domain`](../substrate-search-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-search-ignore`](../substrate-search-ignore/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
