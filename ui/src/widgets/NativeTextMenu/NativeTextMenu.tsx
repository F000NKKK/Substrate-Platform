import { useEffect, useRef } from "react";
import { useT } from "../../infra/i18n";
import { ContextMenu, useContextMenu, type ContextMenuItem } from "../ContextMenu";

const TEXT_TYPES = new Set(["text", "search", "url", "tel", "password", "email"]);
type Field = HTMLInputElement | HTMLTextAreaElement;
type Snapshot = { field: Field; value: string; from: number; to: number; direction: "forward" | "backward" | "none" };

function textField(target: EventTarget | null): Field | null {
  if (target instanceof HTMLTextAreaElement) return target.disabled ? null : target;
  if (target instanceof HTMLInputElement && TEXT_TYPES.has(target.type) && !target.disabled) return target;
  return null;
}

function snapshot(field: Field): Snapshot {
  return { field, value: field.value, from: field.selectionStart ?? 0, to: field.selectionEnd ?? 0, direction: field.selectionDirection ?? "none" };
}

/** A menu must never commit a blur-driven editor or overwrite a changed value
 * while an asynchronous clipboard permission prompt is open. */
function restore(s: Snapshot): boolean {
  const { field } = s;
  if (!field.isConnected || field.disabled || field.value !== s.value) return false;
  field.focus({ preventScroll: true });
  if (field.selectionStart !== null) field.setSelectionRange(s.from, s.to, s.direction);
  return true;
}

function command(s: Snapshot, name: string, value?: string) {
  if (restore(s)) document.execCommand(name, false, value);
}

function canCommand(name: string) {
  return typeof document.queryCommandEnabled === "function" && document.queryCommandEnabled(name);
}

/**
 * Document-wide last-resort menu for plain HTML text fields. Specialized
 * designers/editors/terminal menus win by cancelling contextmenu themselves.
 * Native OS dialogs and native date/file pickers aren't part of this menu.
 * Mount once at the application's root.
 */
export function NativeTextMenu() {
  const t = useT();
  const menu = useContextMenu<Snapshot>();
  const menuRef = useRef(menu);
  menuRef.current = menu;
  useEffect(() => {
    const open = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      const field = textField(event.target);
      if (!field) {
        const node = event.target instanceof Element ? event.target : null;
        // Real OS controls keep their native interaction. Ordinary surfaces
        // without actions must not fall through to the WebView's Back/Reload.
        if (!node?.closest("input[type=file], input[type=date], input[type=time], input[type=datetime-local], input[type=month], input[type=week], select")) event.preventDefault();
        return;
      }
      if (field.closest("[data-sp-native-keys]")) return;
      field.focus({ preventScroll: true });
      menuRef.current.openAtPoint(snapshot(field), event);
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.defaultPrevented || (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey))) return;
      const field = textField(event.target);
      if (!field || field.closest("[data-sp-native-keys]")) return;
      event.preventDefault();
      const bounds = field.getBoundingClientRect();
      menuRef.current.openAtPosition(snapshot(field), bounds.left, bounds.bottom, field);
    };
    document.addEventListener("contextmenu", open);
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("contextmenu", open);
      document.removeEventListener("keydown", keyboard);
    };
  }, []);
  const s = menu.target?.node;
  const items: ContextMenuItem[] = s ? [
    { label: t("Undo"), shortcut: "Ctrl+Z", disabled: s.field.readOnly || !canCommand("undo"), onSelect: () => command(s, "undo") },
    { label: t("Redo"), shortcut: "Ctrl+Y", disabled: s.field.readOnly || !canCommand("redo"), onSelect: () => command(s, "redo") },
    { label: t("Cut"), shortcut: "Ctrl+X", separatorBefore: true, disabled: s.field.readOnly || s.field instanceof HTMLInputElement && s.field.type === "password" || s.field.selectionStart !== null && s.from === s.to, onSelect: () => command(s, "cut") },
    { label: t("Copy"), shortcut: "Ctrl+C", disabled: s.field instanceof HTMLInputElement && s.field.type === "password" || s.field.selectionStart !== null && s.from === s.to, onSelect: () => command(s, "copy") },
    { label: t("Paste"), shortcut: "Ctrl+V", disabled: s.field.readOnly || !navigator.clipboard?.readText, onSelect: () => {
      void navigator.clipboard.readText().then(text => command(s, "insertText", text)).catch(() => {});
    } },
    { label: t("Select All"), shortcut: "Ctrl+A", separatorBefore: true, disabled: s.value.length === 0, onSelect: () => {
      if (restore(s)) s.field.select();
    } },
  ] : [];
  return <ContextMenu target={menu.target} items={items} onClose={menu.close} preserveFocus keyboardNavigation />;
}
