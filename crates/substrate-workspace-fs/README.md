# substrate-workspace-fs

For a reviewed bulk text change, `replace_text_batch` compares exact preview snapshots, stages sibling replacement and recovery files, and uses an atomic rename for each individual file. Ordinary failures roll back prior replacements without overwriting concurrent edits; failed rollback returns preserved recovery paths. It is not a crash-atomic multi-file filesystem transaction. The caller must authorize every path first.

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-workspace-fs.svg)](https://crates.io/crates/substrate-workspace-fs) [![docs.rs](https://docs.rs/substrate-workspace-fs/badge.svg)](https://docs.rs/substrate-workspace-fs)

Version shown is the 0.7 candidate source version. Until publication, use the matching path dependency from this checkout; the `cargo add` command is for the published version.

```sh
cargo add substrate-workspace-fs@0.1.2
```

The workspace on the real file system: listing and changing folders and files
(`dir`), `copy_new`, `read_text`, `DirectoryWatcher` for changes made outside
the IDE, and `DiskPaths`, the resolver the workspace checks paths with.

**Layer and context:** infra · workspace

- For: a file tree's listing, an editor's open and save, Copy and Paste, a
  watcher that coalesces a burst of changes into one batch.
- Not for: deciding whether a path may be touched (`substrate-workspace-app`'s
  `Workspace::check`, called by the host first).

## Usage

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

## 0.7.0 candidate source

The candidate adds `create_text_new(path, contents)` to exclusively create reviewed text in an existing directory. It does not create parents or overwrite a collision; the host checks the authorized workspace and canonical parent first. The watcher uses notify 9 (9.0.1 in the reviewed lockfile); Windows filesystem bindings use windows-sys 0.101. This is not a multi-file crash-atomic transaction.

## Depends on / used by

- Direct workspace dependencies: [`substrate-lock`](../substrate-lock/README.md), [`substrate-message`](../substrate-message/README.md), [`substrate-workspace-app`](../substrate-workspace-app/README.md), [`substrate-workspace-domain`](../substrate-workspace-domain/README.md).
- Build-time workspace dependencies: None.
- Development and test dependencies: None.
- Referenced by workspace manifests: [`substrate-host-contract`](../substrate-host-contract/README.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.md).

## License

AGPL-3.0-only; see [LICENSE](../../LICENSE).
