# substrate-project-app

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-project-app.svg)](https://crates.io/crates/substrate-project-app) [![docs.rs](https://docs.rs/substrate-project-app/badge.svg)](https://docs.rs/substrate-project-app)

通过产品注册的 SolutionFormat 和 ProjectFormat 打开及保存解决方案和项目。Formats 选择第一个能读取文件的格式；以其他格式保存可转换。错误以 ProjectError 表示。具体格式（.sln、.csproj 等）由产品实现，模型在 domain。

**层与上下文:** app · project-model

## 安装

```sh
cargo add substrate-project-app@0.1.0
```

## 使用示例

```rust
use std::path::Path;

use substrate_project_app::Formats;

let formats = Formats::default();
assert!(formats.load_solution(Path::new("App.sln")).is_err());
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-message`](../substrate-message/README.zh-CN.md), [`substrate-project-domain`](../substrate-project-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： 无。

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
