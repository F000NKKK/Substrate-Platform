# substrate-installer-fs

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-installer-fs.svg)](https://crates.io/crates/substrate-installer-fs) [![docs.rs](https://docs.rs/substrate-installer-fs/badge.svg)](https://docs.rs/substrate-installer-fs)

HomeLayout 在指定 home 下安排 products、components、cache、staging；DiskFiles 将 staging 移到目标位置，成功替换前保留旧目录，支持跨磁盘复制和 macOS bundle 的 Contents/Home。HostProducts 在 Linux 安装 AppImage 或 Debian 文件及 .desktop，在 Windows 静默运行 setup，在 macOS 解压 .app 并链接至 ~/Applications。各平台的纯计划在所有宿主测试；Unpacker、ToolRunner 和 InstalledStore 通过端口注入。

**层与上下文:** infra · installer

## 安装

```sh
cargo add substrate-installer-fs@0.1.4
```

## 使用示例

```rust
use substrate_installer_app::ports::placement::{InstallFiles, InstallLayout};
use substrate_installer_fs::{DiskFiles, HomeLayout};

let home = tempfile::tempdir()?;
let layout = HomeLayout::new(home.path());
let destination = home.path().join("components/jdk/21");
let staging = layout.staging(&destination);
std::fs::create_dir_all(&staging)?;
std::fs::write(staging.join("release"), "21")?;

let placed = DiskFiles.promote(&staging, &destination)?;
assert_eq!(std::fs::read_to_string(placed.join("release"))?, "21");
# Ok::<(), Box<dyn std::error::Error>>(())
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-installer-app`](../substrate-installer-app/README.zh-CN.md), [`substrate-installer-domain`](../substrate-installer-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： 无。

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
