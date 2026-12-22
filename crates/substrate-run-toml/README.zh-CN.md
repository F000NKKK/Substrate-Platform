# substrate-run-toml

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-run-toml.svg)](https://crates.io/crates/substrate-run-toml) [![docs.rs](https://docs.rs/substrate-run-toml/badge.svg)](https://docs.rs/substrate-run-toml)

parse_workflow 将 TOML 解析为 substrate-run-domain 的 workflow 类型；具体格式由私有 serde 镜像实现，domain 不依赖 serde。无效文件返回 FileError。不执行 workflow。

**层与上下文:** infra · run

## 安装

```sh
cargo add substrate-run-toml@0.1.0
```

## 使用示例

```rust
let file = substrate_run_toml::parse_workflow(
    "[workflow.ci]\nsteps = [{ run = \"cargo\", args = [\"test\"] }]",
)?;
assert!(file.workflow.contains_key("ci"));
# Ok::<(), substrate_run_toml::FileError>(())
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-run-domain`](../substrate-run-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： 无。

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
