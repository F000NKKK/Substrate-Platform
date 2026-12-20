# Substrate native UI

An egui adapter for the Substrate design system. The native and React renderers
read the same CSS design tokens; native hosts do not load a WebView. The crate
supplies widgets, not an event loop or a product-specific workflow.

A native host adds `substrate-ui-native` by path and uses egui 0.37. Install the
theme once before drawing the first frame; on Windows Segoe UI is used when
installed without discarding the host's other fonts. Bundled egui fonts keep
Latin and Cyrillic text usable when system fonts are not available.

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
