# substrate-workspace-fs

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-workspace-fs.svg)](https://crates.io/crates/substrate-workspace-fs) [![docs.rs](https://docs.rs/substrate-workspace-fs/badge.svg)](https://docs.rs/substrate-workspace-fs)

真实文件系统适配器：dir 列出并修改目录，copy_new 和 read_text 复制及读取，DirectoryWatcher 将外部变更合并为批次；DiskPaths 解析路径。用于文件树、打开和保存、复制粘贴。宿主必须通过 Workspace::check 验证路径权限后再调用适配器。

对于已确认的批量文本修改，`replace_text_batch` 比较精确的预览快照，预先在同目录准备替换及恢复文件，然后逐个原子替换。普通失败时回滚之前的修改，不覆盖并发编辑；若回滚失败，则返回保留的恢复副本路径。它不是跨文件的崩溃原子事务。宿主必须先验证每个路径。

**层与上下文:** infra · workspace

## 安装

此处版本为 0.7 候选源码版本。发布前使用同一 checkout 的 path 依赖；`cargo add` 命令用于版本发布后。

```sh
cargo add substrate-workspace-fs@0.1.2
```

## 使用示例

```rust
use substrate_workspace_fs::dir;

let folder = std::env::temp_dir().join("substrate-workspace-fs-readme");
std::fs::create_dir_all(&folder)?;
dir::create_file(&folder.join("a.txt"))?;
let names: Vec<_> = dir::list(&folder)?.into_iter().map(|entry| entry.name).collect();
assert_eq!(names, ["a.txt"]);
dir::remove(&folder)?;
# Ok::<(), std::io::Error>(())
```

## 0.7.0 候选源码

候选版新增 `create_text_new(path, contents)`，在已有目录中独占创建审查后的文本，不创建父目录或覆盖冲突；宿主先检查授权工作区和规范父路径。Watcher 使用 notify 9（锁文件为 9.0.1），Windows 文件系统绑定使用 windows-sys 0.101。它不是崩溃原子的多文件事务。

## Crate 依赖关系

- 直接工作区依赖： [`substrate-lock`](../substrate-lock/README.zh-CN.md), [`substrate-message`](../substrate-message/README.zh-CN.md), [`substrate-workspace-app`](../substrate-workspace-app/README.zh-CN.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-host-contract`](../substrate-host-contract/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
