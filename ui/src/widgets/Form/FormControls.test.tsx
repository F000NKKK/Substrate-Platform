import { act, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SelectField } from "./SelectField";
import { NumberField } from "./NumberField";
import { HexColorField } from "./HexColorField";
import { hexToHsl, hslToHex } from "../../infra/color";

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => { act(() => roots.splice(0).forEach((root) => root.unmount())); document.body.innerHTML = ""; });
function mount(node: ReactNode) {
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host); roots.push(root); act(() => root.render(node)); return host;
}
function press(node: HTMLElement, key: string) { act(() => node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }))); }
function type(input: HTMLInputElement, text: string) {
  act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text); input.dispatchEvent(new Event("input", { bubbles: true })); });
}
const options = [{ value: "en", label: "English" }, { value: "none", label: "Unavailable", disabled: true }, { value: "ru", label: "Русский", group: "Languages" }, { value: "zh", label: "简体中文", group: "Languages" }];

describe("SelectField", () => {
  it("opens a real themed list, skips disabled rows and commits by keyboard", () => {
    const changed = vi.fn();
    const host = mount(<SelectField aria-label="Language" value="en" options={options} onChange={changed} />);
    expect(host.querySelector("select")).toBeNull();
    const trigger = host.querySelector<HTMLElement>('[role="combobox"]')!;
    press(trigger, "ArrowDown");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe("Languages");
    press(trigger, "ArrowDown");
    expect(document.getElementById(trigger.getAttribute("aria-activedescendant")!)?.textContent).toContain("Русский");
    press(trigger, "Enter");
    expect(changed).toHaveBeenLastCalledWith("ru");
    expect(document.querySelector('[role="listbox"]')).toBeNull();
  });
  it("cancels, handles typeahead and Tab without committing, accepts pointer choices", () => {
    const changed = vi.fn(); const host = mount(<SelectField value="en" options={options} onChange={changed} />);
    const trigger = host.querySelector<HTMLElement>('[role="combobox"]')!;
    press(trigger, "简");
    expect(document.getElementById(trigger.getAttribute("aria-activedescendant")!)?.textContent).toContain("简体中文");
    press(trigger, "Escape"); expect(changed).not.toHaveBeenCalled();
    press(trigger, "Enter"); press(trigger, "End"); press(trigger, "Tab"); expect(changed).not.toHaveBeenCalled();
    act(() => trigger.click());
    const disabled = document.querySelector<HTMLElement>('[role="option"][aria-disabled="true"]')!;
    act(() => disabled.click()); expect(changed).not.toHaveBeenCalled();
    act(() => [...document.querySelectorAll<HTMLElement>('[role="option"]')].at(-1)!.click());
    expect(changed).toHaveBeenCalledWith("zh");
  });
  it("does not open a disabled combobox and dismisses outside clicks", () => {
    const changed = vi.fn();
    const host = mount(<><SelectField value="en" options={options} onChange={changed} disabled /><SelectField value="en" options={options} onChange={changed} /></>);
    const [disabled, trigger] = [...host.querySelectorAll<HTMLElement>('[role="combobox"]')];
    act(() => disabled.click()); expect(document.querySelector('[role="listbox"]')).toBeNull();
    act(() => trigger.click());
    act(() => document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
    expect(document.querySelector('[role="listbox"]')).toBeNull();
  });
});

describe("NumberField", () => {
  it("keeps drafts, rejects bounds and fractions for integer fields, and steps with keys/buttons", () => {
    const changed = vi.fn();
    function Demo() { const [value, set] = useState(14); return <NumberField value={value} min={8} max={40} integer aria-label="Font Size" onChange={(v) => { changed(v); set(v); }} />; }
    const host = mount(<Demo />); const input = host.querySelector<HTMLInputElement>('[role="spinbutton"]')!;
    expect(input.type).toBe("text"); expect(input.getAttribute("aria-valuemin")).toBe("8");
    type(input, ""); type(input, "4"); type(input, "9.5"); expect(changed).not.toHaveBeenCalled();
    press(input, "Escape"); expect(input.value).toBe("14");
    type(input, "39"); expect(changed).toHaveBeenLastCalledWith(39);
    press(input, "ArrowUp"); expect(changed).toHaveBeenLastCalledWith(40);
    press(input, "ArrowUp"); expect(changed.mock.calls).toHaveLength(2);
    expect(host.querySelector<HTMLButtonElement>('.is-up')!.disabled).toBe(true);
    act(() => host.querySelector<HTMLButtonElement>('.is-down')!.click()); expect(changed).toHaveBeenLastCalledWith(39);
    type(input, "100"); act(() => input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    expect(input.value).toBe("39");
  });
  it("supports decimal increments, localized input and clearing optional values", () => {
    const cleared = vi.fn(), changed = vi.fn();
    function Demo() { const [value, set] = useState(0.1); return <NumberField value={value} min={0} step={0.05} onClear={cleared} onChange={(v) => { changed(v); set(v); }} />; }
    const host = mount(<Demo />); const input = host.querySelector<HTMLInputElement>('input')!;
    type(input, "0,25"); expect(changed).toHaveBeenLastCalledWith(0.25);
    press(input, "ArrowUp"); expect(changed).toHaveBeenLastCalledWith(0.3);
    type(input, ""); act(() => input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))); expect(cleared).toHaveBeenCalledOnce();
  });
});

describe("HexColorField", () => {
  it("round-trips RGB exactly and updates through the shared picker, never a native color input", () => {
    for (const value of ["#000000", "#ffffff", "#12ab34", "#af336b", "#0099ff"]) expect(hslToHex(hexToHsl(value)!)).toBe(value);
    expect(hexToHsl("#bad")).toBeNull();
    const changed = vi.fn(); const host = mount(<HexColorField value="#12ab34" onChange={changed} />);
    act(() => host.querySelector<HTMLButtonElement>('button')!.click());
    expect(document.querySelector('input[type="color"]')).toBeNull();
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    type(dialog.querySelector<HTMLInputElement>('input[aria-label="HEX"]')!, "#123456");
    expect(changed).toHaveBeenLastCalledWith("#123456");
    press(dialog, "Escape"); expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe("floating color picker drag", () => {
  function dragPointer(target: HTMLElement, type: string, init: PointerEventInit = {}) {
    const event = new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 7, isPrimary: true,
      pointerType: "mouse", button: 0, buttons: 1, clientX: 225, clientY: 145,
      ...init,
    });
    act(() => target.dispatchEvent(event));
    return event;
  }

  function picker() {
    const outerPointer = vi.fn();
    const host = mount(<div onPointerDown={outerPointer}><HexColorField value="#12ab34" onChange={vi.fn()} /></div>);
    act(() => host.querySelector<HTMLButtonElement>("button")!.click());
    const dialog = document.querySelector<HTMLElement>(".sp-color-picker")!;
    const header = dialog.querySelector<HTMLElement>(".sp-color-picker-header")!;
    const capture = new Set<number>();
    header.setPointerCapture = vi.fn((id: number) => { capture.add(id); });
    header.hasPointerCapture = (id: number) => capture.has(id);
    header.releasePointerCapture = vi.fn((id: number) => { capture.delete(id); });
    return { dialog, header, outerPointer };
  }

  it("uses one captured pointer, suppresses native drag/selection, moves past the header, and releases on cancel", () => {
    const { dialog, header, outerPointer } = picker();
    const title = header.querySelector<HTMLElement>(".sp-label")!;
    expect(dragPointer(title, "pointerdown").defaultPrevented).toBe(true);
    expect(outerPointer).not.toHaveBeenCalled(); // portal events must not drag the resource row
    expect(header.setPointerCapture).toHaveBeenCalledWith(7);
    const nativeDrag = new Event("dragstart", { bubbles: true, cancelable: true });
    act(() => title.dispatchEvent(nativeDrag));
    expect(nativeDrag.defaultPrevented).toBe(true);
    // Captured pointer events keep arriving on the header even when its
    // coordinates are far beyond its bounds.
    dragPointer(header, "pointermove", { clientX: 650, clientY: 400, pointerId: 8 });
    expect(dialog.style.left).toBe("200px");
    dragPointer(header, "pointermove", { clientX: 650, clientY: 400 });
    expect(dialog.style.left).toBe("625px");
    expect(dialog.style.top).toBe("395px");
    expect(document.querySelectorAll(".sp-color-picker")).toHaveLength(1);
    expect(document.querySelectorAll(".sp-color-wheel-canvas")).toHaveLength(1);
    dragPointer(header, "pointercancel");
    expect(header.releasePointerCapture).toHaveBeenCalledWith(7);
    dragPointer(header, "pointermove", { clientX: 700, clientY: 500 });
    expect(dialog.style.left).toBe("625px");
    expect(dialog.style.top).toBe("395px");
  });

  it("ignores nonprimary, right button and child controls, and clears lost capture", () => {
    const { dialog, header } = picker();
    const close = header.querySelector<HTMLButtonElement>("button")!;
    expect(dragPointer(close, "pointerdown").defaultPrevented).toBe(false);
    expect(dragPointer(header, "pointerdown", { button: 2, buttons: 2 }).defaultPrevented).toBe(false);
    expect(dragPointer(header, "pointerdown", { isPrimary: false }).defaultPrevented).toBe(false);
    expect(header.setPointerCapture).not.toHaveBeenCalled();
    dragPointer(header, "pointerdown");
    dragPointer(header, "lostpointercapture");
    dragPointer(header, "pointermove", { clientX: 700, clientY: 500 });
    expect(dialog.style.left).toBe("200px");
    dragPointer(header, "pointerdown");
    dragPointer(header, "pointermove", { clientX: 245, clientY: 165 });
    expect(dialog.style.left).toBe("220px");
    dragPointer(header, "pointerup", { buttons: 0 });
    dragPointer(header, "pointermove", { clientX: 700, clientY: 500 });
    expect(dialog.style.left).toBe("220px");
    act(() => close.click());
    expect(document.querySelector(".sp-color-picker")).toBeNull();
  });
});
