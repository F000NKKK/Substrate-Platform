# substrate-project-domain

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-project-domain.svg)](https://crates.io/crates/substrate-project-domain) [![docs.rs](https://docs.rs/substrate-project-domain/badge.svg)](https://docs.rs/substrate-project-domain)

解决方案与项目模型：Solution、Project、ProjectEntry、Configuration、Section；ProjectStandard 定义项目类型，ProjectError 描述打开和构建顺序错误。区段及有序属性保留模型不认识的数据。纯类型，无 I/O 和 serde。产品格式及标准目录位于 app/toml。

**层与上下文:** domain · project-model

## 安装

```sh
cargo add substrate-project-domain@0.1.0
```

## 使用示例

```rust
use substrate_project_domain::ProjectStandard;

let standards = [ProjectStandard {
    id: "rust".into(),
    detect_files: vec!["Cargo.toml".into()],
}];
let files = vec!["Cargo.toml".to_string()];
assert_eq!(ProjectStandard::detect(&files, &standards).as_deref(), Some("rust"));
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-host-contract`](../substrate-host-contract/README.zh-CN.md), [`substrate-project-app`](../substrate-project-app/README.zh-CN.md), [`substrate-project-toml`](../substrate-project-toml/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
