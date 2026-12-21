import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEventHandler, type KeyboardEvent, type KeyboardEventHandler } from "react";
import { createPortal } from "react-dom";
import "./SelectField.css";

export interface SelectOption {
  value: string;
  label: string;
  /** Options with the same group are listed together in first-appearance order. */
  group?: string;
  disabled?: boolean;
}

export interface SelectFieldProps {
  id?: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  title?: string;
  autoFocus?: boolean;
  autoOpen?: boolean;
  /** Optional callback for accepting the current value without a change. */
  onAccept?: (value: string) => void;
  "aria-label"?: string;
  onFocus?: FocusEventHandler<HTMLButtonElement>;
  onBlur?: FocusEventHandler<HTMLButtonElement>;
  onKeyDown?: KeyboardEventHandler<HTMLButtonElement>;
}

const MARGIN = 8;
const GAP = 2;
const MAX_HEIGHT = 280;
const TYPEAHEAD_MS = 700;

/** A themed select-only combobox. The popup is ours, not a WebView/OS select menu. */
export function SelectField({ id, value, options, onChange, disabled, className, title, autoFocus, autoOpen, onAccept, "aria-label": ariaLabel, onFocus, onBlur, onKeyDown }: SelectFieldProps) {
  const listId = useId();
  const anchor = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const typeahead = useRef({ text: "", at: 0 });
  const groups = [...new Set(options.map((option) => option.group))];
  const ordered = groups.flatMap((group) => options.filter((option) => option.group === group));
  const selected = ordered.findIndex((option) => option.value === value);
  const enabled = ordered.flatMap((option, i) => option.disabled ? [] : [i]);
  const optionId = (i: number) => `${listId}-${i}`;
  const close = () => { setOpen(false); typeahead.current.text = ""; };
  const openList = (last = false) => {
    setActive(enabled.includes(selected) ? selected : (last ? enabled.at(-1) : enabled[0]) ?? -1);
    setOpen(true);
  };
  function pick(i: number) {
    const option = ordered[i];
    if (!option || option.disabled) return;
    close();
    if (option.value !== value) onChange(option.value);
    else onAccept?.(option.value);
  }
  function move(delta: number) {
    const i = enabled.indexOf(active);
    setActive(enabled[Math.max(0, Math.min(enabled.length - 1, i < 0 && delta < 0 ? enabled.length - 1 : i + delta))] ?? -1);
  }
  function key(event: KeyboardEvent<HTMLButtonElement>) {
    const k = event.key;
    if (k === "Tab") { close(); onKeyDown?.(event); return; }
    if (k === "Escape" && open) { event.preventDefault(); event.stopPropagation(); close(); return; }
    if (k === "ArrowDown" || k === "ArrowUp" || k === "Home" || k === "End") {
      event.preventDefault(); event.stopPropagation();
      if (!open) openList(k === "ArrowUp" || k === "End");
      if (k === "Home" || k === "End") setActive((k === "Home" ? enabled[0] : enabled.at(-1)) ?? -1);
      else if (open) move(k === "ArrowDown" ? 1 : -1);
      return;
    }
    if (k === "Enter" || k === " ") {
      event.preventDefault(); event.stopPropagation();
      if (open) pick(active); else openList();
      return;
    }
    if (k.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault(); event.stopPropagation();
      const now = Date.now();
      const letter = k.toLocaleLowerCase();
      let text = now - typeahead.current.at < TYPEAHEAD_MS ? typeahead.current.text + letter : letter;
      if ([...text].every((c) => c === letter)) text = letter;
      typeahead.current = { text, at: now };
      const start = enabled.indexOf(open ? active : selected) + 1;
      const search = [...enabled.slice(start), ...enabled.slice(0, start)];
      const match = search.find((i) => ordered[i].label.toLocaleLowerCase().startsWith(text));
      if (!open) openList();
      if (match !== undefined) setActive(match);
      return;
    }
    onKeyDown?.(event);
  }

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      if (!anchor.current || !popup.current) return;
      const rect = anchor.current.getBoundingClientRect();
      const node = popup.current;
      node.style.minWidth = `${Math.min(rect.width, Math.max(0, innerWidth - 2 * MARGIN))}px`;
      const below = Math.max(0, innerHeight - rect.bottom - MARGIN - GAP);
      const above = Math.max(0, rect.top - MARGIN - GAP);
      const height = Math.min(node.scrollHeight, MAX_HEIGHT);
      const flip = below < height && above > below;
      const room = Math.min(MAX_HEIGHT, flip ? above : below);
      node.style.maxHeight = `${room}px`;
      node.style.left = `${Math.max(MARGIN, Math.min(rect.left, innerWidth - node.offsetWidth - MARGIN))}px`;
      node.style.top = `${flip ? Math.max(MARGIN, rect.top - GAP - node.offsetHeight) : rect.bottom + GAP}px`;
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, options]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!anchor.current?.contains(target) && !popup.current?.contains(target)) close();
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  useEffect(() => {
    if (open && active >= 0) document.getElementById(optionId(active))?.scrollIntoView?.({ block: "nearest" });
  }, [open, active, listId]);
  useEffect(() => { if (disabled) close(); else if (autoOpen) openList(); }, [disabled, autoOpen]);

  const renderOption = (option: SelectOption, i: number) => (
    <div key={option.value} id={optionId(i)} role="option" aria-selected={option.value === value} aria-disabled={option.disabled || undefined}
      className={`sp-select-option${i === active ? " is-active" : ""}`} onPointerMove={() => { if (!option.disabled) setActive(i); }}
      onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()} onClick={(event) => { event.stopPropagation(); pick(i); }}>
      <span>{option.label}</span>
      {option.value === value && <span className="sp-select-check" aria-hidden="true">✓</span>}
    </div>
  );
  return <>
    <button ref={anchor} id={id} type="button" className={`sp-form-select${className ? ` ${className}` : ""}`} role="combobox" aria-label={ariaLabel}
      aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
      disabled={disabled} title={title} autoFocus={autoFocus} onFocus={onFocus} onBlur={(event) => { close(); onBlur?.(event); }}
      onClick={(event) => { event.stopPropagation(); if (open) close(); else openList(); }} onDoubleClick={(event) => event.stopPropagation()} onKeyDown={key}>
      <span>{ordered[selected]?.label ?? value}</span>
    </button>
    {open && createPortal(<div ref={popup} id={listId} role="listbox" aria-label={ariaLabel} className="sp-select-popup">
      {groups.map((group) => {
        const entries = ordered.flatMap((option, i) => option.group === group ? [renderOption(option, i)] : []);
        return group === undefined ? entries : <div key={group} role="group" aria-label={group}><div className="sp-select-group">{group}</div>{entries}</div>;
      })}
    </div>, document.body)}
  </>;
}
