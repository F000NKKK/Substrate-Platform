# substrate-workspace-domain

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-workspace-domain.svg)](https://crates.io/crates/substrate-workspace-domain) [![docs.rs](https://docs.rs/substrate-workspace-domain/badge.svg)](https://docs.rs/substrate-workspace-domain)

工作区类型：Roots、WorkspaceError、DirectoryEntry、EntryKind，以及将产品自定义文件类型读为文本的 TextView 和 TextViews。无 I/O 和 serde；定义公共访问边界及文本视图。路径解析及磁盘操作由独立 crates 执行。

**层与上下文:** domain · workspace

## 安装

```sh
cargo add substrate-workspace-domain@0.1.0
```

## 使用示例

```rust
use std::path::Path;

use substrate_workspace_domain::Roots;

let mut roots = Roots::default();
roots.admit(Path::new("/work/app"));
assert!(roots.covers(Path::new("/work/app/src/main.rs")));
assert!(!roots.covers(Path::new("/work/other")));
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-host-contract`](../substrate-host-contract/README.zh-CN.md), [`substrate-git-gitcli`](../substrate-git-gitcli/README.zh-CN.md), [`substrate-search-ignore`](../substrate-search-ignore/README.zh-CN.md), [`substrate-workspace-fs`](../substrate-workspace-fs/README.zh-CN.md), [`substrate-workspace-app`](../substrate-workspace-app/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
