# 快速入门

[English](quick-start.md) | [Русский](quick-start.ru.md) | 简体中文

## 1. 使用 Rust 启动真实进程

要求：Rust 1.100、Cargo 和标准系统 shell。创建一个新的二进制 crate：

```sh
cargo +1.100.0 new substrate-demo
cd substrate-demo
cargo +1.100.0 add substrate-run-app@0.1.0 substrate-run-domain@0.1.0 substrate-run-process@0.1.0
```

替换 `src/main.rs`：

```rust
use substrate_run_app::{LogSink, spawn};
use substrate_run_domain::Task;
use substrate_run_process::SystemLauncher;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let sink = LogSink::new();
    sink.on_push(|line| println!("{:?}: {}", line.level, line.text));

    let mut task = Task::new("cargo").arg("--version");
    task = task.cwd(std::env::current_dir()?);
    let exit = spawn(&SystemLauncher, &task, sink)?.wait();
    assert!(exit.success, "Cargo failed: {:?}", exit.code);
    Ok(())
}
```

```sh
cargo +1.100.0 run
```

示例启动 Cargo，将其输出逐行送到控制台，并检查退出状态。不需要 IDE、Tauri 或 JavaScript。

## 2. 将源代码 UI 添加到 React 产品

使用 Node.js 24 和 React 19。将对应发布标签的源代码克隆到产品旁边：

```sh
git clone --branch v0.6.0 https://github.com/F000NKKK/Substrate-Platform.git
npm ci --prefix Substrate-Platform/ui
```

在产品的目录中运行：

```sh
npm install ../Substrate-Platform/ui
```

UI 以源代码形式提供，产品的构建工具必须编译 TypeScript/TSX。将 checkout 保持在所选发布标签。参见 [窗口示例](../README.zh-CN.md#-ui-软件包) 和 [宿主契约](../crates/substrate-host-contract/README.md)。

## 3. 连接后端

如果使用 Tauri，请选择 [tauri-plugin-substrate](../tauri-plugin/README.md) 所需的 Cargo features。本机和 UI 共享命令与事件契约。产品声明自己的语言服务器和调试器配置，而不是为编辑器编写语言专有规则。

对于 Tauri 2，在 `src-tauri/Cargo.toml` 中固定已发布的插件并启用所需 feature：

```toml
[dependencies]
tauri-plugin-substrate = { version = "0.4.0", features = ["fs", "lsp", "state"] }
```

在 Tauri Builder 中注册 `.plugin(tauri_plugin_substrate::init())`，产品目录使用 `init_with(Options)`。在相应窗口 capability 中授予 `substrate:default`。UI 和宿主插件必须来自同一发布；开发功能应使用相同源代码提交和 path 依赖，不要将新 UI 与旧插件混用。参见[编辑器智能与宿主集成](editor-intelligence.zh-CN.md)。

- [上下文图](context-map.zh-CN.md)
- [安装器](installer.zh-CN.md)
- [发布说明](releases/0.6.0.zh-CN.md)

- [0.7.0 候选发布说明](releases/0.7.0.zh-CN.md)
