# substrate-state-json

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-state-json.svg)](https://crates.io/crates/substrate-state-json) [![docs.rs](https://docs.rs/substrate-state-json/badge.svg)](https://docs.rs/substrate-state-json)

持久化小型 IDE 状态：read_json 对缺失或损坏文件返回空对象；write_json 通过同级临时文件原子替换；private_dir 创建不受版本控制的项目本机目录。WORKSPACE_FILE 和 APP_STATE_FILE 定义文件名。保存哪些数据由产品决定。

**层与上下文:** infra · ide-state

## 安装

```sh
cargo add substrate-state-json@0.1.0
```

## 使用示例

```rust
use substrate_state_json::{read_json, write_json};

let file = std::env::temp_dir().join(format!("state-json-doc-{}.json", std::process::id()));
write_json(&file, &serde_json::json!({ "open": ["a.rs"] }))?;
assert_eq!(read_json(&file)["open"][0], "a.rs");
std::fs::remove_file(&file)?;
# Ok::<(), Box<dyn std::error::Error>>(())
```

## Crate 依赖关系

- 直接工作区依赖： [`substrate-message`](../substrate-message/README.zh-CN.md).
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： [`substrate-host-contract`](../substrate-host-contract/README.zh-CN.md), [`tauri-plugin-substrate`](../../tauri-plugin/README.zh-CN.md).

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
