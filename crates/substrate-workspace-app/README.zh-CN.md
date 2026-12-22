# substrate-workspace-app

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-workspace-app.svg)](https://crates.io/crates/substrate-workspace-app) [![docs.rs](https://docs.rs/substrate-workspace-app/badge.svg)](https://docs.rs/substrate-workspace-app)

Workspace 保存用户打开的目录及当前项目。Workspace::check 和 Boundary 通过 PathResolver 端口检查路径是否处于这些目录内。宿主命令必须检查同一边界。类型在 domain，真实文件系统在 fs。

**层与上下文:** app · workspace

## 安装

```sh
cargo add substrate-workspace-app@0.1.0
```

## 使用示例

```rust
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use substrate_workspace_app::Workspace;
use substrate_workspace_app::ports::PathResolver;

#[derive(Debug)]
struct Disk;

impl PathResolver for Disk {
    fn canonicalize(&self, path: &Path) -> io::Result<PathBuf> {
        path.canonicalize()
    }
}

let workspace = Workspace::new(Arc::new(Disk));
let here = std::env::temp_dir();
workspace.open(&here)?;
assert!(workspace.check(&here.join("not-yet-created.txt")).is_ok());
# Ok::<(), substrate_workspace_domain::WorkspaceError>(())
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-lock`](../substrate-lock/README.zh-CN.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-workspace-fs`](../substrate-workspace-fs/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
