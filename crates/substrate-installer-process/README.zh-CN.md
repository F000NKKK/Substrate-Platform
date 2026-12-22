# substrate-installer-process

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-installer-process.svg)](https://crates.io/crates/substrate-installer-process) [![docs.rs](https://docs.rs/substrate-installer-process/badge.svg)](https://docs.rs/substrate-installer-process)

ProcessToolRunner 通过实际 rustup 与 cargo 执行类型化 ToolCommand，使用系统环境、stdout/stderr 及独立进程组。Unix 上通过 SIGSTOP 暂停，其他系统等待步骤结束；取消时终止进程树。返回 cargo bin 或安装程序路径。缺少 rustup 时 RustupBootstrap 通过注入的 RustupInitFetcher 下载 rustup-init，不安装默认 toolchain 地运行并删除临时文件；未配置 bootstrap 则返回 Unavailable。

**层与上下文:** infra · installer

## 安装

```sh
cargo add substrate-installer-process@0.1.4
```

## 使用示例

```rust
use substrate_installer_process::{CargoBin, ProcessSystemDetector, ProcessToolRunner, host_platform};

if let (Some(bin), Some(platform)) = (CargoBin::from_environment(), host_platform()) {
    let _runner = ProcessToolRunner::new(bin.clone(), platform);
    let _detector = ProcessSystemDetector::new(bin);
}
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-installer-app`](../substrate-installer-app/README.zh-CN.md), [`substrate-installer-domain`](../substrate-installer-domain/README.zh-CN.md), [`substrate-process`](../substrate-process/README.zh-CN.md), [`substrate-run-process`](../substrate-run-process/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： 无。

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
