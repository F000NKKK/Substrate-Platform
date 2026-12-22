# substrate-dap-toml

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-dap-toml.svg)](https://crates.io/crates/substrate-dap-toml) [![docs.rs](https://docs.rs/substrate-dap-toml/badge.svg)](https://docs.rs/substrate-dap-toml)

产品调试适配器列表的文件格式。parse_adapters 将 TOML 转为 Adapters：包含 languages、command、args、env 和 launch_defaults 的 [adapter.<id>] 表。只有此适配器了解 TOML 结构，模型和运行逻辑分别属于 domain/app。

**层与上下文:** infra · debug-adapter

## 安装

```sh
cargo add substrate-dap-toml@0.1.0
```

## 使用示例

```rust
use substrate_dap_toml::parse_adapters;

let adapters = parse_adapters(
    r#"
    [adapter.lldb]
    languages = ["rust"]
    command = "lldb-dap"
    "#,
)?;
assert_eq!(adapters.for_language("rust").map(|a| a.id.as_str()), Some("lldb"));
# Ok::<(), substrate_dap_domain::DapError>(())
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-dap-domain`](../substrate-dap-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 引用此 crate 的工作区清单： 无。

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
