# substrate-installer-data

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-installer-data.svg)](https://crates.io/crates/substrate-installer-data) [![docs.rs](https://docs.rs/substrate-installer-data/badge.svg)](https://docs.rs/substrate-installer-data)

安装器文件使用 Substrate Data。parse_catalog 解析支持注释、不加引号的键及带标签的来源类型的文本目录；newer_revision 检查修订号；parse_needs 解析兼容性要求。BinaryInstalledStore 将类型、ID、版本和路径记录保存为带版本的二进制文件并原子替换。文件不存在时返回空集合；损坏或不同格式则返回空集合并报告 StoreWarning。文本错误以 Problem 提供行、列、值路径与 Substrate Data 错误码。

**层与上下文:** infra · installer

## 安装

```sh
cargo add substrate-installer-data@0.1.2
```

## 使用示例

```rust
use substrate_installer_data::{CatalogFileError, parse_catalog, parse_needs};

let catalog = parse_catalog(
    r#"{
        revision: 3,
        manifest: "release.data",
        groups: [{ id: "build", name: "Build tools" }],
        components: [{
            id: "rust.toolchain",     // comments are fine
            name: "Rust toolchain",
            description: "rustc and cargo.",
            group: "build",
            source: { kind: "rustup", toolchain: "1.100" },
        }],
    }"#,
)?;
assert_eq!(catalog.revision(), 3);
assert_eq!(catalog.components().len(), 1);

let bad = parse_catalog("{ groups: [{ id: \"Build\", name: \"B\" }] }").unwrap_err();
assert!(matches!(&bad, CatalogFileError::Invalid { problems } if problems[0].location.map(|at| at.line) == Some(1)));

let needs = parse_needs(r#"{ requires: { "yog.cli": ">=0.47.0" } }"#)?;
assert_eq!(needs.requires.len(), 1);
# Ok::<(), Box<dyn std::error::Error>>(())
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-installer-app`](../substrate-installer-app/README.zh-CN.md), [`substrate-installer-domain`](../substrate-installer-domain/README.zh-CN.md), [`substrate-lock`](../substrate-lock/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： 无。

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
