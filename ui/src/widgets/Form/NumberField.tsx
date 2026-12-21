import { useEffect, useRef, useState } from "react";
import { TextField } from "../TextField";
import "./NumberField.css";

export interface NumberFieldProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
  disabled?: boolean;
  className?: string;
  title?: string;
  "aria-label"?: string;
  /** Optional value: clearing the field and leaving it restores the caller's default. */
  onClear?: () => void;
}

/** A bounded numeric editor with one keyboard focus target and themed step buttons. */
export function NumberField({ value, onChange, min = -Infinity, max = Infinity, step = 1, integer, disabled, className, title, "aria-label": label, onClear }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const committed = useRef(value);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (committed.current !== value) {
      committed.current = value;
      setDraft(null);
    }
  }, [value]);
  const parse = (text: string): number | undefined => {
    const normalized = text.trim().replace(",", ".");
    if (!normalized || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(normalized)) return undefined;
    const n = Number(normalized);
    return Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)) ? n : undefined;
  };
  const write = (n: number) => {
    if (n === committed.current) return;
    committed.current = n;
    onChange(n);
  };
  const finish = () => {
    if (draft !== null && draft.trim() === "") onClear?.();
    setDraft(null);
  };
  const bump = (direction: number) => {
    const base = draft === null ? value : parse(draft) ?? value;
    const increment = Number.isFinite(step) && step > 0 ? step : 1;
    const next = Math.max(min, Math.min(max, Number((base + direction * increment).toPrecision(12))));
    if (Number.isFinite(next)) write(integer ? Math.round(next) : next);
    setDraft(null);
  };
  const now = draft === null ? value : parse(draft) ?? value;
  return (
    <span className={`sp-number-field${className ? ` ${className}` : ""}`} title={title}>
      <TextField ref={field} type="text" inputMode={integer ? "numeric" : "decimal"} role="spinbutton" aria-label={label}
        aria-valuenow={now} aria-valuemin={Number.isFinite(min) ? min : undefined} aria-valuemax={Number.isFinite(max) ? max : undefined}
        value={draft ?? String(value)} disabled={disabled} onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          const n = parse(text);
          if (n !== undefined) write(n);
        }} onBlur={finish} onKeyDown={(event) => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault(); event.stopPropagation(); bump(event.key === "ArrowUp" ? 1 : -1);
          } else if (event.key === "Enter") { event.preventDefault(); finish(); }
          else if (event.key === "Escape") { event.stopPropagation(); setDraft(null); }
        }} />
      <span className="sp-number-steps">
        <button type="button" className="sp-number-step is-up" tabIndex={-1} aria-label={`${label ?? ""} +`.trim()} disabled={disabled || now >= max}
          onMouseDown={(event) => event.preventDefault()} onClick={() => { field.current?.focus(); bump(1); }}><span aria-hidden="true" /></button>
        <button type="button" className="sp-number-step is-down" tabIndex={-1} aria-label={`${label ?? ""} −`.trim()} disabled={disabled || now <= min}
          onMouseDown={(event) => event.preventDefault()} onClick={() => { field.current?.focus(); bump(-1); }}><span aria-hidden="true" /></button>
      </span>
    </span>
  );
}
