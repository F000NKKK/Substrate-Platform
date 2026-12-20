import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import { languageIntelligence } from "./languageIntelligence";
import { fromLspSignatureHelp } from "./lspSignature";
import type { LanguageSignature, SignatureRequest } from "./signatureHelp";

const doc = "fn sum(left: i32, right: i32) -> i32";
const left = doc.indexOf("left");
const right = doc.indexOf("right");
const signature = (second = false): LanguageSignature => ({
  label: doc,
  active: second ? { from: right, to: right + 10 } : { from: left, to: left + 9 },
  documentation: [{ kind: "markdown", value: second ? "The **right** value." : "The **left** value." }],
});

it("selects the LSP overload and its UTF-16 parameter range, including a supplementary character", () => {
  const result = fromLspSignatureHelp({
    signatures: [
      { label: "fallback()" },
      { label: "fn 🧪(x: u8, y: u8)", activeParameter: 1, parameters: [
        { label: [6, 11] }, { label: [13, 18], documentation: "Second argument." },
      ] },
    ],
    activeSignature: 1, activeParameter: 0,
  });
  expect(result?.label.slice(result.active?.from, result.active?.to)).toBe("y: u8");
  expect(result?.documentation).toEqual(["Second argument."]);
});

it("does not mark a guessed substring when a legacy parameter label is ambiguous", () => {
  expect(fromLspSignatureHelp({ signatures: [{ label: "x(x)", parameters: [{ label: "x" }] }] })?.active).toBeUndefined();
  expect(fromLspSignatureHelp({ signatures: [{ label: "test(x)", activeParameter: null, parameters: [{ label: "x" }] }] })?.active).toBeUndefined();
  expect(fromLspSignatureHelp({ signatures: [{ label: "test(x)", parameters: [{ label: [5, 6] }] }] })?.active)
    .toEqual({ from: 5, to: 6 });
});

function editor(get: (request: SignatureRequest) => Promise<LanguageSignature | null>) {
  const parent = document.body.appendChild(document.createElement("div"));
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: "sum", selection: { anchor: 3 },
      extensions: languageIntelligence({ signatureTriggers: ["(", ","], signatures: get }),
    }),
  });
  vi.spyOn(view, "hasFocus", "get").mockReturnValue(true);
  return view;
}

function type(view: EditorView, text: string) {
  const from = view.state.selection.main.head;
  view.dispatch({ changes: { from, insert: text }, selection: { anchor: from + text.length }, userEvent: "input.type" });
}

function shortcut(view: EditorView, key: string, ctrlKey = false, shiftKey = false) {
  const press = new KeyboardEvent("keydown", { key, ctrlKey, shiftKey, bubbles: true, cancelable: true });
  view.contentDOM.dispatchEvent(press);
  return press.defaultPrevented;
}

it("tracks the active argument, shows its documentation, and closes with Escape", async () => {
  const get = vi.fn(async ({ text }: SignatureRequest) => text.endsWith(")") ? null : signature(text.includes(",")));
  const view = editor(get);
  try {
    type(view, "(");
    await vi.waitFor(() => expect(view.dom.querySelector(".sp-active-parameter")?.textContent).toBe("left: i32"));
    type(view, "1,");
    await vi.waitFor(() => expect(view.dom.querySelector(".sp-active-parameter")?.textContent).toBe("right: i32"));
    expect(view.dom.querySelector(".sp-parameter-info strong:not(.sp-active-parameter)")?.textContent).toBe("right");
    expect(get.mock.calls.map(([r]) => [r.trigger, r.retrigger])).toEqual([["(", false], [",", true]]);
    expect(shortcut(view, "Escape")).toBe(true);
    expect(view.dom.querySelector(".sp-parameter-info")).toBeNull();
    expect(shortcut(view, " ", true, true)).toBe(true);
    await vi.waitFor(() => expect(view.dom.querySelector(".sp-active-parameter")).not.toBeNull());
    type(view, ")");
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(4));
    expect(view.dom.querySelector(".sp-parameter-info")).toBeNull();
  } finally { view.destroy(); }
});

it("cannot reopen a dismissed card or put an old answer at a new caret", async () => {
  const pending: ((result: LanguageSignature | null) => void)[] = [];
  const view = editor(() => new Promise((resolve) => pending.push(resolve)));
  try {
    type(view, "(");
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    expect(shortcut(view, "Escape")).toBe(true);
    pending[0](signature());
    await Promise.resolve();
    expect(view.dom.querySelector(".sp-parameter-info")).toBeNull();
    type(view, ",");
    await vi.waitFor(() => expect(pending).toHaveLength(2));
    view.dispatch({ selection: { anchor: 0 } });
    pending[1](signature(true));
    await Promise.resolve();
    expect(view.dom.querySelector(".sp-parameter-info")).toBeNull();
  } finally { view.destroy(); }
});
