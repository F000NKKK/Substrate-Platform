//! Exercise the published widget API using a real egui frame, without a window.

use egui::{Context, Event, Modifiers, PointerButton, Pos2, RawInput, Rect, Shape, vec2};
use substrate_ui_native::{
    ButtonVariant, PlatformTheme, button, caption, confirmation, output_panel, progress,
};

fn input(events: Vec<Event>) -> RawInput {
    RawInput {
        screen_rect: Some(Rect::from_min_size(Pos2::ZERO, vec2(640.0, 480.0))),
        events,
        ..RawInput::default()
    }
}

#[test]
fn renders_shared_widgets_and_cyrillic_in_an_egui_frame() -> Result<(), &'static str> {
    let theme = PlatformTheme::load().ok_or("missing platform theme")?;
    let ctx = Context::default();
    theme.install(&ctx);
    let mut output = ctx.run_ui(input(Vec::new()), |ui| {
        assert_eq!(ui.visuals().panel_fill, theme.panel);
        let font = egui::TextStyle::Button.resolve(ui.style());
        assert_eq!(font.size.to_bits(), theme.font_size.to_bits());
        assert!(ui.fonts_mut(|fonts| fonts.has_glyphs(&font, "Продолжить")));
        let mono = egui::TextStyle::Monospace.resolve(ui.style());
        assert!(ui.fonts_mut(|fonts| fonts.has_glyphs(&mono, "Журнал")));
        for variant in [
            ButtonVariant::Primary,
            ButtonVariant::Subtle,
            ButtonVariant::Ghost,
        ] {
            let response = ui.add(button(&theme, "Продолжить", variant));
            assert!(response.rect.height() >= theme.control_height);
        }
        ui.label(caption(&theme, "Состояние"));
        ui.add(progress(&theme, Some(0.5), false));
        ui.add(progress(&theme, None, true));
        output_panel(ui, &["[WARN] Waiting".into(), "[ERROR] Failed".into()]);
    });
    output.textures_delta.clear();
    let text: Vec<_> = output
        .shapes
        .iter()
        .filter_map(|shape| match &shape.shape {
            Shape::Text(text) => text
                .galley
                .job
                .sections
                .first()
                .map(|section| (text.galley.text(), section.format.color)),
            _ => None,
        })
        .collect();
    assert!(text.contains(&("Продолжить", theme.accent_text)));
    assert!(text.iter().any(|(label, _)| *label == "50%"));
    assert!(text.contains(&("[WARN] Waiting", theme.warning)));
    assert!(text.contains(&("[ERROR] Failed", theme.danger)));
    assert!(
        !ctx.tessellate(output.shapes, output.pixels_per_point)
            .is_empty()
    );
    Ok(())
}

fn draw_confirmation(ui: &mut egui::Ui, theme: &PlatformTheme) -> Option<bool> {
    confirmation(
        ui,
        theme,
        "Proceed with this test?",
        "Example",
        "Accept",
        "Decline",
    )
}

#[test]
fn confirmation_accept_and_decline_are_distinct_clicks() -> Result<(), &'static str> {
    let theme = PlatformTheme::load().ok_or("missing platform theme")?;
    for (title, expected) in [("Accept", true), ("Decline", false)] {
        let ctx = Context::default();
        theme.install(&ctx);
        let initial = ctx.run_ui(input(Vec::new()), |ui| {
            assert_eq!(draw_confirmation(ui, &theme), None);
        });
        let target = initial
            .shapes
            .iter()
            .find_map(|s| match &s.shape {
                Shape::Text(text) if text.galley.text() == title => {
                    Some(text.pos + text.galley.rect.center().to_vec2())
                }
                _ => None,
            })
            .ok_or("confirmation action was not painted");
        initial.drop_without_applying_deltas();
        let target = target?;
        let mut result = None;
        let button_event = |pressed| Event::PointerButton {
            pos: target,
            button: PointerButton::Primary,
            pressed,
            modifiers: Modifiers::NONE,
        };
        for events in [
            vec![Event::PointerMoved(target), button_event(true)],
            vec![button_event(false)],
        ] {
            let output = ctx.run_ui(input(events), |ui| {
                result = draw_confirmation(ui, &theme).or(result);
            });
            output.drop_without_applying_deltas();
        }
        assert_eq!(result, Some(expected));
    }
    Ok(())
}
