# substrate-git-gitcli

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-git-gitcli.svg)](https://crates.io/crates/substrate-git-gitcli) [![docs.rs](https://docs.rs/substrate-git-gitcli/badge.svg)](https://docs.rs/substrate-git-gitcli)

GitCli 适配器使用用户配置运行 Git 可执行文件，并将 status --porcelain=v2、log、for-each-ref 和 stash list 的输出转换为领域类型。保留用户配置的 hooks、凭证助手和 pull.rebase。操作的执行顺序由 app 的 WriteLock 管理。

**层与上下文:** infra · source-control

## 安装

```sh
cargo add substrate-git-gitcli@0.1.0
```

## 使用示例

```rust
use std::path::Path;

use substrate_git_app::ports::WorkingTree;
use substrate_git_gitcli::GitCli;
use substrate_workspace_domain::TextViews;

let git = GitCli::new(TextViews::default());
// `None` when the folder isn't in a repository (or git isn't installed).
let _status = git.status(Path::new("."));
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-git-app`](../substrate-git-app/README.zh-CN.md), [`substrate-git-domain`](../substrate-git-domain/README.zh-CN.md), [`substrate-message`](../substrate-message/README.zh-CN.md), [`substrate-process`](../substrate-process/README.zh-CN.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
