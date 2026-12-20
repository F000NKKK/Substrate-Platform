//! Brand-neutral native components mirroring the platform widget contracts.

use egui::{Button, ProgressBar, RichText, ScrollArea, Ui, vec2};

use crate::PlatformTheme;

/// Semantic button variants shared with the web UI.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ButtonVariant {
    /// Main action.
    Primary,
    /// Secondary action.
    Subtle,
    /// Quiet action.
    Ghost,
}

/// Construct a themed native button using the platform control metrics.
pub fn button<'a>(theme: &PlatformTheme, text: &'a str, variant: ButtonVariant) -> Button<'a> {
    let (fill, foreground) = match variant {
        ButtonVariant::Primary => (theme.accent, theme.accent_text),
        ButtonVariant::Subtle => (theme.control, theme.text),
        ButtonVariant::Ghost => (egui::Color32::TRANSPARENT, theme.muted),
    };
    Button::new(RichText::new(text).color(foreground))
        .fill(fill)
        .min_size(vec2(0.0, theme.control_height))
}

/// Secondary text using the platform muted text token.
#[must_use]
pub fn caption(theme: &PlatformTheme, text: impl Into<String>) -> RichText {
    RichText::new(text.into())
        .size(theme.small_font_size)
        .color(theme.muted)
}

/// Determinate or indeterminate progress with platform accent.
pub fn progress(theme: &PlatformTheme, fraction: Option<f32>, active: bool) -> ProgressBar {
    let fraction = progress_fraction(fraction);
    let bar = ProgressBar::new(fraction.unwrap_or_default())
        .fill(theme.accent)
        .animate(active && fraction.is_none());
    if fraction.is_some() {
        bar.show_percentage()
    } else {
        bar
    }
}

fn progress_fraction(fraction: Option<f32>) -> Option<f32> {
    fraction
        .filter(|value| value.is_finite())
        .map(|value| value.clamp(0.0, 1.0))
}

/// Display an operation log in a scrollable output panel.
///
/// Standard warning and error prefixes are styled using the installed theme.
/// The caller keeps ownership of the log and controls its history limit.
pub fn output_panel(ui: &mut Ui, lines: &[String]) {
    ScrollArea::vertical().stick_to_bottom(true).show(ui, |ui| {
        for line in lines {
            let visuals = ui.visuals();
            let text = RichText::new(line).monospace();
            let text = match log_level(line) {
                LogLevel::Info => text,
                LogLevel::Warning => text.color(visuals.warn_fg_color),
                LogLevel::Error => text.color(visuals.error_fg_color),
            };
            ui.label(text);
        }
    });
}

#[derive(Debug, PartialEq, Eq)]
enum LogLevel {
    Info,
    Warning,
    Error,
}

fn log_level(line: &str) -> LogLevel {
    let Some((tag, _)) = line
        .trim_start()
        .strip_prefix('[')
        .and_then(|line| line.split_once(']'))
    else {
        return LogLevel::Info;
    };
    if tag.eq_ignore_ascii_case("error") {
        LogLevel::Error
    } else if tag.eq_ignore_ascii_case("warn") || tag.eq_ignore_ascii_case("warning") {
        LogLevel::Warning
    } else {
        LogLevel::Info
    }
}

/// Show an inline confirmation and return the chosen action, if any.
#[expect(
    clippy::too_many_arguments,
    reason = "The Recovery host already uses the four text fields as separate arguments"
)]
pub fn confirmation(
    ui: &mut Ui,
    theme: &PlatformTheme,
    message: &str,
    subject: &str,
    accept: &str,
    decline: &str,
) -> Option<bool> {
    ui.separator();
    ui.label(RichText::new(message).color(theme.warning));
    ui.label(RichText::new(subject).strong());
    ui.horizontal(|ui| {
        let accepted = ui
            .add(button(theme, accept, ButtonVariant::Primary))
            .clicked();
        let declined = ui
            .add(button(theme, decline, ButtonVariant::Subtle))
            .clicked();
        if accepted {
            Some(true)
        } else {
            declined.then_some(false)
        }
    })
    .inner
}

#[cfg(test)]
mod tests {
    use super::{LogLevel, log_level, progress_fraction};

    #[test]
    fn only_a_finite_fraction_is_determinate() {
        for value in [f32::NAN, f32::INFINITY, f32::NEG_INFINITY] {
            assert_eq!(progress_fraction(Some(value)), None);
        }
        assert_eq!(progress_fraction(None), None);
        assert_eq!(progress_fraction(Some(-1.0)), Some(0.0));
        assert_eq!(progress_fraction(Some(0.5)), Some(0.5));
        assert_eq!(progress_fraction(Some(1.5)), Some(1.0));
    }

    #[test]
    fn only_a_leading_recognized_prefix_sets_log_severity() {
        for (line, expected) in [
            ("   [wArN] text", LogLevel::Warning),
            ("[WARNING] text", LogLevel::Warning),
            ("[ERROR]", LogLevel::Error),
            ("normal [error]", LogLevel::Info),
            ("[warning", LogLevel::Info),
            ("[other]", LogLevel::Info),
        ] {
            assert_eq!(log_level(line), expected);
        }
    }
}
