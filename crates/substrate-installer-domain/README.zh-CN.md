# substrate-installer-domain

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-installer-domain.svg)](https://crates.io/crates/substrate-installer-domain) [![docs.rs](https://docs.rs/substrate-installer-domain/badge.svg)](https://docs.rs/substrate-installer-domain)

纯安装领域模型：Catalog 包含产品、工作负载、组件及安装器自身；Source 表示来源；Release、Asset 表示发布；Selection、Why 表示选择及原因；Change、Plan 描述变更；Needs/check 检查兼容性；InstalledSet、Event 描述状态和进度。标识符、平台、版本和摘要在构造时验证。不包含 I/O、网络、进程、async 或 serde。

**层与上下文:** domain · installer

## 安装

```sh
cargo add substrate-installer-domain@0.1.2
```

## 使用示例

```rust
use substrate_installer_domain::versions::{Version, VersionRequirement};

let newer = Version::new("0.47.1")?;
let older = Version::new("v0.47")?;
assert!(newer.compare(&older).is_gt());
assert!(VersionRequirement::new(">=0.47.0, <0.48")?.matches(&newer));
# Ok::<(), substrate_installer_domain::versions::VersionError>(())
```

## Crate 依赖关系

- 直接工作区依赖： 无。
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-installer-app`](../substrate-installer-app/README.zh-CN.md), [`substrate-installer-data`](../substrate-installer-data/README.zh-CN.md), [`substrate-installer-archive`](../substrate-installer-archive/README.zh-CN.md), [`substrate-installer-fs`](../substrate-installer-fs/README.zh-CN.md), [`substrate-installer-http`](../substrate-installer-http/README.zh-CN.md), [`substrate-installer-process`](../substrate-installer-process/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
