//! Use fonts already installed on the host instead of distributing them.

use std::path::PathBuf;

use egui::{Context, FontData, FontFamily, FontInsert, FontPriority, InsertFontFamily};

pub(crate) fn install(ctx: &Context) {
    for (name, family, paths) in [
        ("Substrate OS sans", FontFamily::Proportional, sans()),
        ("Substrate OS mono", FontFamily::Monospace, mono()),
    ] {
        if let Some(bytes) = paths.iter().find_map(|path| std::fs::read(path).ok()) {
            ctx.add_font(FontInsert {
                name: name.into(),
                data: FontData::from_owned(bytes),
                families: vec![InsertFontFamily {
                    family,
                    priority: FontPriority::Lowest,
                }],
            });
        }
    }
}

#[cfg(target_os = "linux")]
fn sans() -> Vec<PathBuf> {
    [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/TTF/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf",
        "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    ]
    .into_iter()
    .map(PathBuf::from)
    .collect()
}

#[cfg(target_os = "linux")]
fn mono() -> Vec<PathBuf> {
    [
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
        "/usr/share/fonts/dejavu/DejaVuSansMono.ttf",
        "/usr/share/fonts/TTF/DejaVuSansMono.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationMono-Regular.ttf",
    ]
    .into_iter()
    .map(PathBuf::from)
    .collect()
}

#[cfg(target_os = "macos")]
fn sans() -> Vec<PathBuf> {
    vec!["/System/Library/Fonts/Supplemental/Arial.ttf".into()]
}

#[cfg(target_os = "macos")]
fn mono() -> Vec<PathBuf> {
    vec![
        "/System/Library/Fonts/Supplemental/Courier New.ttf".into(),
        "/System/Library/Fonts/Menlo.ttc".into(),
    ]
}

#[cfg(windows)]
fn sans() -> Vec<PathBuf> {
    windows_fonts("segoeui.ttf")
}

#[cfg(windows)]
fn mono() -> Vec<PathBuf> {
    windows_fonts("consola.ttf")
}

#[cfg(windows)]
fn windows_fonts(name: &str) -> Vec<PathBuf> {
    std::env::var_os("SystemRoot")
        .map(|root| PathBuf::from(root).join("Fonts").join(name))
        .into_iter()
        .collect()
}

#[cfg(not(any(windows, target_os = "linux", target_os = "macos")))]
fn sans() -> Vec<PathBuf> {
    Vec::new()
}

#[cfg(not(any(windows, target_os = "linux", target_os = "macos")))]
fn mono() -> Vec<PathBuf> {
    Vec::new()
}
