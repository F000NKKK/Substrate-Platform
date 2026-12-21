import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ContextMenu } from "../ContextMenu";
import { NativeTextMenu } from "./NativeTextMenu";

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const originalExec = Object.getOwnPropertyDescriptor(document, "execCommand");

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalExec) Object.defineProperty(document, "execCommand", originalExec);
  else Reflect.deleteProperty(document, "execCommand");
});

const popup = () => document.querySelector(".sp-contextmenu");
const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>(".sp-contextmenu [role=menuitem]")].find(node => node.querySelector(".sp-contextmenu-label")?.textContent === label)!;
const rightClick = async (target: EventTarget) => {
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 40 });
  await act(async () => target.dispatchEvent(event));
  return event;
};

it("opens a platform menu on plain fields without stealing a blur-committing field's focus", async () => {
  const blur = vi.fn();
  const nativeCommand = vi.fn(() => true);
  Object.defineProperty(document, "execCommand", { configurable: true, value: nativeCommand });
  await act(async () => root.render(<><input defaultValue="alpha beta" onBlur={blur} /><NativeTextMenu /></>));
  const field = host.querySelector("input")!;
  field.focus();
  field.setSelectionRange(0, 5);
  expect((await rightClick(field)).defaultPrevented).toBe(true);
  expect(popup()).not.toBeNull();
  expect(document.activeElement).toBe(field);
  expect(blur).not.toHaveBeenCalled();
  expect(button("Copy").disabled).toBe(false);
  await act(async () => button("Copy").click());
  expect(nativeCommand).toHaveBeenCalledWith("copy", false, undefined);
  expect(popup()).toBeNull();
  expect(field.selectionStart).toBe(0);
  expect(field.selectionEnd).toBe(5);
  expect(blur).not.toHaveBeenCalled();
});

it("uses the keyboard menu while leaving editor focus in the field and obeys read-only/password", async () => {
  await act(async () => root.render(<><input defaultValue="hello" readOnly /><input type="password" defaultValue="secret" /><NativeTextMenu /></>));
  const [ro, password] = host.querySelectorAll("input");
  ro.focus();
  ro.select();
  await act(async () => ro.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true, cancelable: true })));
  expect(button("Cut").disabled).toBe(true);
  expect(button("Paste").disabled).toBe(true);
  expect(button("Copy").disabled).toBe(false);
  expect(document.activeElement).toBe(ro);
  await act(async () => ro.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
  expect(popup()).toBeNull();
  password.focus();
  password.select();
  await rightClick(password);
  expect(button("Copy").disabled).toBe(true);
  expect(button("Cut").disabled).toBe(true);
});

it("doesn't replace specialized menus or render an empty popup on ordinary surfaces", async () => {
  await act(async () => root.render(<><input onContextMenu={e => e.preventDefault()} /><div id="blank">blank</div><ContextMenu target={{ mode: "viewport", x: 10, y: 10 }} items={[]} onClose={() => {}} /><NativeTextMenu /></>));
  await rightClick(host.querySelector("input")!);
  expect(popup()).toBeNull();
  expect((await rightClick(host.querySelector("#blank")!)).defaultPrevented).toBe(true);
  expect(popup()).toBeNull();
});
