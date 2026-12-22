# Substrate native UI

[English](README.md) | [Русский](README.ru.md) | **简体中文**

[![crates.io](https://img.shields.io/crates/v/substrate-ui-native.svg)](https://crates.io/crates/substrate-ui-native) [![docs.rs](https://docs.rs/substrate-ui-native/badge.svg)](https://docs.rs/substrate-ui-native)

Substrate 设计系统的 egui 0.37 适配器：与 React 读取同样的 CSS 设计令牌，无需 WebView。在第一帧前安装主题，以本机系统字体补充 fallback 而不替换宿主字体，不附带字体文件。精简 Linux 需安装系统字体，例如 fonts-dejavu-core。提供控件，不提供事件循环或领域 workflow。测试与真实 egui 帧交互，不代表原生窗口或 GPU 测试。

## 安装

```sh
cargo add substrate-ui-native@0.1.0
```

## 使用示例

```rust
use substrate_ui_native::{ButtonVariant, PlatformTheme, button, output_panel, progress};

fn draw(ui: &mut egui::Ui, theme: &PlatformTheme, lines: &[String]) -> bool {
    let run = ui.add(button(theme, "Run", ButtonVariant::Primary)).clicked();
    ui.add(progress(theme, Some(0.5), false));
    output_panel(ui, lines);
    run
}
```

宿主拥有日志缓冲区并决定按钮操作。使用 `confirmation` 请求确认。使用统一的深色调色板，但不保证与 Web UI 逐像素一致。测试：`cargo test --locked -p substrate-ui-native`。

## Crate 依赖关系

- 直接工作区依赖： 无。
- 构建时工作区依赖： 无。
- 开发与测试依赖： 无。
- 引用此 crate 的工作区清单： 无。

## 许可证

AGPL-3.0-only；参见 [LICENSE](../../LICENSE).
