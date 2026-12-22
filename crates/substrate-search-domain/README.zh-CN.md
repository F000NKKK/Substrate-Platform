# substrate-search-domain

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-search-domain.svg)](https://crates.io/crates/substrate-search-domain) [![docs.rs](https://docs.rs/substrate-search-domain/badge.svg)](https://docs.rs/substrate-search-domain)

搜索领域类型：SearchQuery 使用枚举描述大小写、整词及语法，另有 Matcher、FileMask、LineHit、Layout、Scope、结果和 SearchError。正则及 glob 运算不执行 I/O；文件遍历和读取由适配器负责。

**层与上下文:** domain · search

## 安装

```sh
cargo add substrate-search-domain@0.1.1
```

## 使用示例

```rust
use substrate_search_domain::pattern::Matcher;
use substrate_search_domain::query::SearchQuery;

let query = SearchQuery { pattern: "needle".into(), ..SearchQuery::default() };
let matcher = Matcher::new(&query).expect("a valid pattern");
assert_eq!(matcher.find_all("a Needle here", 10), [(2, 8)]);
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-host-contract`](../substrate-host-contract/README.zh-CN.md), [`substrate-search-app`](../substrate-search-app/README.zh-CN.md), [`substrate-search-ignore`](../substrate-search-ignore/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
