# substrate-git-domain

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-git-domain.svg)](https://crates.io/crates/substrate-git-domain) [![docs.rs](https://docs.rs/substrate-git-domain/badge.svg)](https://docs.rs/substrate-git-domain)

Git 领域类型：仓库状态、变更、分支、提交、储藏、差异，以及包含可翻译消息的 GitError。不运行 Git，也不定义 UI DTO；app 提供端口，gitcli 实现端口，Tauri 转换为 UI 类型。

**层与上下文:** domain · source-control

## 安装

```sh
cargo add substrate-git-domain@0.1.0
```

## 使用示例

```rust
use substrate_git_domain::remotes::clone_directory_name;

assert_eq!(
    clone_directory_name("https://github.com/owner/Some-App.git"),
    "Some-App"
);
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-git-app`](../substrate-git-app/README.zh-CN.md), [`substrate-host-contract`](../substrate-host-contract/README.zh-CN.md), [`substrate-git-gitcli`](../substrate-git-gitcli/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
