# Substrate native UI

**English** | [Русский](README.ru.md) | [简体中文](README.zh-CN.md)

[![crates.io](https://img.shields.io/crates/v/substrate-ui-native.svg)](https://crates.io/crates/substrate-ui-native) [![docs.rs](https://docs.rs/substrate-ui-native/badge.svg)](https://docs.rs/substrate-ui-native)

```sh
cargo add substrate-ui-native@0.1.0
```

An egui adapter for the Substrate design system. The native and React renderers
read the same CSS design tokens; native hosts do not load a WebView. The crate
supplies widgets, not an event loop or a product-specific workflow.

A native host adds `substrate-ui-native` from crates.io and uses egui 0.37. Install the
theme once before drawing the first frame. The adapter adds local OS fonts as
fallbacks without replacing fonts configured by the host. It does not ship
font files. On minimal Linux images install a system font such as
`fonts-dejavu-core`, or configure your own egui fonts before installing the
theme.

```rust
use substrate_ui_native::{ButtonVariant, PlatformTheme, button, output_panel, progress};

fn draw(ui: &mut egui::Ui, theme: &PlatformTheme, lines: &[String]) -> bool {
    let run = ui.add(button(theme, "Run", ButtonVariant::Primary)).clicked();
    ui.add(progress(theme, Some(0.5), false));
    output_panel(ui, lines);
    run
}
```

The host owns the log buffer and decides what to do when a button is pressed.
Use `confirmation` for operations that need a separate accept or decline
action. The native adapter implements the canonical dark palette; it does not
claim pixel-for-pixel agreement with the web renderer.

Run `cargo test --locked -p substrate-ui-native` from the workspace. The
integration tests draw and interact with real egui frames, without needing a
window or GPU. They are not a native-window screenshot test.

## Depends on / used by

This standalone adapter depends on egui 0.37. It has no direct workspace-crate dependencies and no other workspace manifest references it. Products may choose it independently of the React and Tauri adapters.
