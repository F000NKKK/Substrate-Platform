# substrate-installer-archive

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-installer-archive.svg)](https://crates.io/crates/substrate-installer-archive) [![docs.rs](https://docs.rs/substrate-installer-archive/badge.svg)](https://docs.rs/substrate-installer-archive)

ArchiveUnpacker 实现 Unpacker，从文件或流中解压 zip、tar.gz、tar.xz 及 Debian 软件包文件，无需外部命令。可移除顶层目录，保留普通 Unix 权限和符号链接（不保留 setuid/setgid），并在条目及数据块之间检查 CancelToken。拒绝绝对路径、..、指向目录外的链接和经过链接的写入，返回 UnpackError::EntryEscapes。不负责下载及安装位置选择。

**层与上下文:** infra · installer

## 安装

此处版本为 0.7 候选源码版本。发布前使用同一 checkout 的 path 依赖；`cargo add` 命令用于版本发布后。

```sh
cargo add substrate-installer-archive@0.1.3
```

## 使用示例

```rust
use std::io::Write;

use substrate_installer_app::control::CancelToken;
use substrate_installer_app::ports::unpacking::{Strip, UnpackRequest, Unpacker};
use substrate_installer_archive::ArchiveUnpacker;
use substrate_installer_domain::releases::ArchiveKind;

// A tar.gz with one file, `top/bin/tool`.
let mut tar = tar::Builder::new(Vec::new());
let mut header = tar::Header::new_gnu();
header.set_size(2);
header.set_mode(0o755);
tar.append_data(&mut header, "top/bin/tool", &b"hi"[..])?;
let mut gz = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast());
gz.write_all(&tar.into_inner()?)?;
let bytes = gz.finish()?;

let folder = tempfile::tempdir()?;
let request = UnpackRequest {
    kind: ArchiveKind::TarGz,
    destination: folder.path(),
    strip: Strip::DropTopFolder,
};
ArchiveUnpacker.unpack_stream(&mut &bytes[..], &request, &CancelToken::new())?;
assert_eq!(std::fs::read(folder.path().join("bin/tool"))?, b"hi");
# Ok::<(), Box<dyn std::error::Error>>(())
```

## 0.7.0 候选源码

0.7 候选版将纯 Rust xz 实现升级为 lzma-rust2 0.26（审查锁文件中为 0.26.1）。归档格式支持和路径/链接限制不变。

## Crate 依赖关系

- 直接工作区依赖： [`substrate-installer-app`](../substrate-installer-app/README.zh-CN.md), [`substrate-installer-domain`](../substrate-installer-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： 无。

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
