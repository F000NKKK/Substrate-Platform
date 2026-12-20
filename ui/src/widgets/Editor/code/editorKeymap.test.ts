import { indentUnit } from "@codemirror/language";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, expect, it } from "vitest";
import { editorKeymap } from "./editorKeymap";

let view: EditorView | undefined;
afterEach(() => {
  view?.destroy();
  document.body.replaceChildren();
});

function open(doc: string, selection: EditorSelection, readOnly = false) {
  view = new EditorView({
    state: EditorState.create({
      doc, selection,
      extensions: [editorKeymap, indentUnit.of("    "), EditorState.readOnly.of(readOnly), EditorState.allowMultipleSelections.of(true)],
    }),
    parent: document.body,
  });
  return view;
}

function press(view: EditorView, modifiers: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key: "Tab", code: "Tab", bubbles: true, cancelable: true, ...modifiers });
  view.contentDOM.dispatchEvent(event);
  return event.defaultPrevented;
}

it("inserts four spaces after an existing space and keeps Tab in the editor", () => {
  const editor = open("let x = ", EditorSelection.single(8));
  expect(press(editor)).toBe(true);
  expect(editor.state.doc.toString()).toBe("let x =     ");
  expect(editor.state.selection.main.head).toBe(12);
});

it("indents a selected block and Shift+Tab outdents it", () => {
  const editor = open("a\nb", EditorSelection.single(0, 3));
  expect(press(editor)).toBe(true);
  expect(editor.state.doc.toString()).toBe("    a\n    b");
  expect(press(editor, { shiftKey: true })).toBe(true);
  expect(editor.state.doc.toString()).toBe("a\nb");
});

it("does not swallow Ctrl+Tab or edit a read-only document", () => {
  const editor = open("a", EditorSelection.single(0), true);
  expect(press(editor)).toBe(false);
  expect(press(editor, { ctrlKey: true })).toBe(false);
  expect(editor.state.doc.toString()).toBe("a");
});
