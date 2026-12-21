import { useEffect, useState } from "react";
import { TextField } from "../../widgets/TextField";
import { ColorWheel } from "../../widgets/ColorWheel";
import { Button } from "../../widgets/Button";
import { IconButton } from "../../widgets/IconButton";
import { Label } from "../../widgets/Label";
import { Swatch } from "../../widgets/Swatch";
import { useDraggable } from "../../infra/hooks";
import { sameColor, hexToHsl, hslToHex, type HslColor } from "../../infra/color";
import { IconClose } from "../../infra/icons";
import { useT } from "../../infra/i18n";
import "./ColorPickerWindow.css";

export interface ColorPickerWindowProps {
  title?: string;
  value: HslColor;
  presets?: readonly HslColor[];
  defaultValue?: HslColor;
  onChange: (color: HslColor) => void;
  onClose: () => void;
}

/**
 * The one universal color picker in the platform — a real floating window
 * (draggable, closable), not a cramped popover. Anything that needs to let
 * the user pick a color should open this rather than rolling its own.
 */
export function ColorPickerWindow({ title, value, presets, defaultValue, onChange, onClose }: ColorPickerWindowProps) {
  const t = useT();
  const { pos, handlers } = useDraggable({ x: 200, y: 140 });
  const hex = hslToHex(value);
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); }
    };
    document.addEventListener("keydown", closeOnEscape, true);
    return () => document.removeEventListener("keydown", closeOnEscape, true);
  }, [onClose]);

  return (
    <div className="sp-color-picker" role="dialog" aria-label={title ?? t("Select Color")} style={{ left: pos.x, top: pos.y }}>
      <div className="sp-color-picker-header" {...handlers}>
        <Label>{title ?? t("Select Color")}</Label>
        <IconButton aria-label={t("Close")} onClick={onClose}>
          <IconClose />
        </IconButton>
      </div>

      <div className="sp-color-picker-body">
        <ColorWheel
          hue={value.h}
          saturation={value.s / 100}
          lightness={value.l / 100}
          onChange={(h, s) => { setDraft(null); onChange({ ...value, h, s: Math.round(s * 100) }); }}
        />

        <div className="sp-color-picker-field">
          <Label>{t("Lightness")}</Label>
          <input
            type="range"
            className="sp-color-picker-slider"
            min={0}
            max={100}
            value={value.l}
            onChange={(e) => { setDraft(null); onChange({ ...value, l: Number(e.target.value) }); }}
          />
        </div>

        <div className="sp-color-picker-field">
          <Label>HEX</Label>
          <TextField aria-label="HEX" value={draft ?? hex} spellCheck={false} onChange={(event) => {
            setDraft(event.target.value);
            const parsed = hexToHsl(event.target.value);
            if (parsed) onChange(parsed);
          }} onBlur={() => setDraft(null)} onKeyDown={(event) => {
            if (event.key === "Enter") setDraft(null);
          }} />
        </div>

        {presets && presets.length > 0 && (
          <div className="sp-color-picker-field">
            <Label>{t("Presets")}</Label>
            <div className="sp-color-picker-swatches">
              {presets.map((preset) => (
                <Swatch
                  key={`${preset.h}-${preset.s}-${preset.l}`}
                  color={preset}
                  active={sameColor(preset, value)}
                  onClick={() => { setDraft(null); onChange(preset); }}
                />
              ))}
            </div>
          </div>
        )}

        {defaultValue && (
          <Button variant="ghost" onClick={() => { setDraft(null); onChange(defaultValue); }}>
            {t("Reset to default")}
          </Button>
        )}
      </div>
    </div>
  );
}
