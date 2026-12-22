# substrate-lsp-domain

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-lsp-domain.svg)](https://crates.io/crates/substrate-lsp-domain) [![docs.rs](https://docs.rs/substrate-lsp-domain/badge.svg)](https://docs.rs/substrate-lsp-domain)

语言与服务器模型（Languages、Language、ServerDefinition）、通知、file:// URI 及 LspError。参数和结果保持 JSON，不执行 I/O，不使用 serde derive。服务器可明确声明客户端命令与 ClientAction 的映射，编辑器不会执行任意命令。协议与 TOML 分别在 app、toml。

**层与上下文:** domain · language-server

## 安装

```sh
cargo add substrate-lsp-domain@0.3.0
```

## 使用示例

```rust
use std::path::Path;

use substrate_lsp_domain::{Language, Languages, ServerDefinition};

let languages = Languages::new(vec![Language {
    id: "rust".into(),
    extensions: vec!["rs".into()],
    file_names: Vec::new(),
    server: Some(ServerDefinition::new("rust-analyzer")),
}]);
assert_eq!(languages.for_path(Path::new("src/main.rs")).map(|l| l.id.as_str()), Some("rust"));
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-host-contract`](../substrate-host-contract/README.zh-CN.md), [`substrate-lsp-app`](../substrate-lsp-app/README.zh-CN.md), [`substrate-lsp-toml`](../substrate-lsp-toml/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
