import { useRef, useState, type MouseEventHandler } from "react";
import { createPortal } from "react-dom";
import { hexToHsl, hslToHex } from "../../infra/color";
import { useT } from "../../infra/i18n";
import { ColorPickerWindow } from "../../windows/ColorPickerWindow";
import "./HexColorField.css";

export interface HexColorFieldProps {
  value: string;
  /** Optional swatch presentation, e.g. an RGBA preview when the caller owns alpha. */
  preview?: string;
  onChange: (hex: string) => void;
  disabled?: boolean;
  className?: string;
  title?: string;
  "aria-label"?: string;
  onOpenChange?: (open: boolean) => void;
  onContextMenu?: MouseEventHandler<HTMLButtonElement>;
}

/** The platform color picker, for an RGB hex value. The caller retains independent alpha. */
export function HexColorField({ value, preview, onChange, disabled, className, title, "aria-label": label, onOpenChange, onContextMenu }: HexColorFieldProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const color = hexToHsl(value) ?? { h: 0, s: 0, l: 0 };
  const name = label ?? title ?? t("Select Color");
  const close = () => {
    setOpen(false);
    onOpenChange?.(false);
    if (!onOpenChange) ref.current?.focus();
  };
  return <>
    <button ref={ref} type="button" className={`sp-hex-color${className ? ` ${className}` : ""}`} aria-label={name} title={title}
      aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onContextMenu={onContextMenu}
      onPointerDown={(event) => { if (onOpenChange) event.preventDefault(); }}
      onMouseDown={(event) => { if (onOpenChange) event.preventDefault(); }}
      onClick={(event) => { event.stopPropagation(); if (open) close(); else { onOpenChange?.(true); setOpen(true); } }}>
      <span style={{ background: preview ?? value }} />
    </button>
    {open && !disabled && createPortal(<ColorPickerWindow title={name} value={color} onChange={(next) => onChange(hslToHex(next))} onClose={close} />, document.body)}
  </>;
}
