# substrate-project-toml

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-project-toml.svg)](https://crates.io/crates/substrate-project-toml) [![docs.rs](https://docs.rs/substrate-project-toml/badge.svg)](https://docs.rs/substrate-project-toml)

parse_standards 按文件顺序从 TOML 加载 ProjectStandard：[[standard]]、id 和 detect_files。此 crate 仅定义标准目录格式，不定义项目模型或项目文件格式。

**层与上下文:** infra · project-model

## 安装

```sh
cargo add substrate-project-toml@0.1.0
```

## 使用示例

```rust
use substrate_project_toml::parse_standards;

let standards = parse_standards(
    r#"
    [[standard]]
    id = "rust"
    detect_files = ["Cargo.toml"]
    "#,
)?;
assert_eq!(standards[0].id, "rust");
# Ok::<(), substrate_project_domain::ProjectError>(())
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-project-domain`](../substrate-project-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 引用此 crate 的工作区清单： 无。

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
