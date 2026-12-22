# substrate-git-app

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-git-app.svg)](https://crates.io/crates/substrate-git-app) [![docs.rs](https://docs.rs/substrate-git-app/badge.svg)](https://docs.rs/substrate-git-app)

版本控制应用层：WorkingTree、History、Diffs、Branches、Stashes、Remotes、Settings 端口；WriteLock 串行化变更、分支、储藏和同步操作，读取直接访问端口。系统 Git 由 substrate-git-gitcli 运行，领域类型在 substrate-git-domain。

**层与上下文:** app · source-control

## 安装

```sh
cargo add substrate-git-app@0.1.0
```

## 使用示例

```rust
use substrate_git_app::WriteLock;

let lock = WriteLock::new();
let held = lock.hold();
drop(held);
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-git-domain`](../substrate-git-domain/README.zh-CN.md), [`substrate-message`](../substrate-message/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-git-gitcli`](../substrate-git-gitcli/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
