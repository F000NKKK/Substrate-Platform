# substrate-lsp-toml

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-lsp-toml.svg)](https://crates.io/crates/substrate-lsp-toml) [![docs.rs](https://docs.rs/substrate-lsp-toml/badge.svg)](https://docs.rs/substrate-lsp-toml)

parse_languages 将产品的 TOML 语言目录转换为 Languages：[language.<id>]、extensions、file_names 和 server 表，包括声明的 client_commands。配置格式只属于此适配器，领域类型和服务器运行逻辑分离。

**层与上下文:** infra · language-server

## 安装

```sh
cargo add substrate-lsp-toml@0.3.0
```

## 使用示例

```rust
use substrate_lsp_toml::parse_languages;

let languages = parse_languages(
    r#"
    [language.rust]
    extensions = ["rs"]
    server = { command = "rust-analyzer" }
    "#,
)?;
assert!(languages.find("rust").is_some());
# Ok::<(), substrate_lsp_domain::LspError>(())
```

```toml
[language.example]
extensions = ["ex"]
[language.example.server]
command = "example-lsp"
client_commands = [{ name = "example.showReferences", action = "show_references" }]
```

## 工作区准备

产品随附的可信目录可以声明可选的准备步骤：

```toml
[language.example.server]
command = "example-lsp"
preparation = { marker = "project.toml", command = "example-prepare", args = ["prepare", "--json"], result_field = "manifestPath", initialization_array = "linkedProjects", timeout_ms = 15000 }
```

工作区根目录中存在标记文件时，共享原生宿主在语言服务器启动锁内
执行一次命令，不进行 shell 展开。命令应返回包含绝对文件路径的 JSON
对象，路径位于 `result_field` 属性中。路径必须处于工作区内，并被追加到
指定的初始化参数数组中，其余参数保持不变。无标记时无需准备步骤。
输出无效、进程失败或超时（最多 30 秒，每个输出流最多 256 KiB）
将阻止语言服务器启动。目录属于产品，而不是工作区。

## Crate 依赖关系

- 直接工作区依赖： [`substrate-lsp-domain`](../substrate-lsp-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 引用此 crate 的工作区清单： 无。

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
