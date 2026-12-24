import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { getEditorView } from "../widgets/Editor/registry/editorRegistry";
import { openFile } from "../documents/fileOpenBus";
import { expect, it, vi } from "vitest";
import { languageIntelligence } from "./languageIntelligence";
import { languageSymbols, resolvedSymbolAt, showLanguageSymbols, symbolDocumentationAt } from "./languageSymbols";

vi.mock("../widgets/Editor/registry/editorRegistry", () => ({ getEditorView: vi.fn() }));
vi.mock("../documents/fileOpenBus", () => ({ openFile: vi.fn() }));

it("jumps by F12 and Shift-click only for a current compiler-resolved token", () => {
  const source = "// 🧪\ni32 Use(i32 value) => value;";
  const declaration = source.indexOf("value");
  const reference = source.lastIndexOf("value");
  const referenceToken = {
    from: reference, to: reference + 5, kind: "parameter" as const,
    definition: { from: declaration, to: declaration + 5 },
  };
  const editor = new EditorView({
    state: EditorState.create({ doc: source, extensions: languageIntelligence({}, { shiftClick: true }) }),
    parent: document.body,
  });
  try {
    showLanguageSymbols(editor, source, [referenceToken]);
    editor.dispatch({ selection: { anchor: reference + 5 } });
    const f12 = () => editor.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "F12", bubbles: true, cancelable: true }));
    expect(f12()).toBe(false);
    expect(editor.state.selection.main.from).toBe(declaration);
    expect(editor.state.selection.main.to).toBe(declaration + 5);
    vi.spyOn(editor, "posAtCoords").mockReturnValue(reference + 2);
    const click = new MouseEvent("mousedown", { button: 0, shiftKey: true, bubbles: true, cancelable: true });
    editor.contentDOM.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(editor.state.selection.main.from).toBe(declaration);
    editor.dispatch({ changes: { from: 0, insert: "// changed\n" }, selection: { anchor: reference + 11 } });
    showLanguageSymbols(editor, source, [referenceToken]);
    expect(f12()).toBe(true);
    expect(editor.state.selection.main.from).toBe(reference + 11);
  } finally { editor.destroy(); }
});

it("shows docs by declaration span and follows only compiler-resolved references", () => {
  const source = "// 🧪\nconst i32 Limit = 2;\ni32 Use() => Limit;";
  const declaration = source.indexOf("Limit");
  const reference = source.lastIndexOf("Limit");
  const from = declaration;
  const to = declaration + 5;
  const editor = new EditorView({
    state: EditorState.create({ doc: source, extensions: [languageSymbols] }),
    parent: document.body,
  });
  try {
    showLanguageSymbols(editor, source, [
      { from, to, kind: "constant", documentation: "The **limit**." },
      { from: reference, to: reference + 5, kind: "constant", definition: { from, to } },
    ]);
    expect(symbolDocumentationAt(editor, declaration)?.documentation).toBe("The **limit**.");
    expect(symbolDocumentationAt(editor, reference)).toEqual({ from: reference, to: reference + 5, documentation: "The **limit**." });
    expect(symbolDocumentationAt(editor, reference + 5)).toBeUndefined();
    editor.dispatch({ changes: { from: 0, insert: "// changed\n" } });
    expect(symbolDocumentationAt(editor, declaration + 11)).toBeUndefined();
  } finally { editor.destroy(); }
});

it("opens a sibling at its declared position and avoids a stale jump in an edited tab", () => {
  const path = "/project/src/Reader.ys";
  const line = "  static i32 Read() => 3;";
  const source = "Read()";
  const initial = new EditorView({
    state: EditorState.create({ doc: source, extensions: languageIntelligence({}, { shiftClick: true }) }),
    parent: document.body,
  });
  const destination = new EditorView({ state: EditorState.create({ doc: "\n" + line }) });
  vi.mocked(getEditorView).mockReturnValue(destination);
  const f12 = () => initial.contentDOM.dispatchEvent(new KeyboardEvent("keydown", {
    key: "F12", bubbles: true, cancelable: true,
  }));
  try {
    showLanguageSymbols(initial, source, [{
      from: 0, to: 4, kind: "method",
      projectDefinition: { path, line: 2, column: 14, line_text: line },
      documentation: "Returns **three**.",
      signature: "static i32 Read()",
    }]);
    expect(f12()).toBe(false);
    expect(openFile).toHaveBeenLastCalledWith({ path, line: 2, column: 14 });
    expect(symbolDocumentationAt(initial, 1)?.documentation).toBe("Returns **three**.");
    expect(symbolDocumentationAt(initial, 1)?.signature).toBe("static i32 Read()");
    destination.dispatch({ changes: { from: 0, insert: "// changed\n" } });
    expect(f12()).toBe(false);
    expect(openFile).toHaveBeenLastCalledWith({ path });
  } finally {
    vi.mocked(getEditorView).mockReset();
    vi.mocked(openFile).mockReset();
    destination.destroy();
    initial.destroy();
  }
});


it("renders deprecation independently of symbol colors and removes it on refresh", () => {
  const text = "Old Fresh";
  const editor = new EditorView({
    state: EditorState.create({ doc: text, extensions: [languageSymbols] }),
    parent: document.body,
  });
  const marks = [{ from: 0, to: 3, kind: "method" as const }, { from: 4, to: 9, kind: "method" as const }];
  try {
    showLanguageSymbols(editor, text, [{ ...marks[0], deprecated: true }, marks[1]]);
    expect(editor.contentDOM.querySelector(".cm-language-symbol-method.cm-language-deprecated")?.textContent).toBe("Old");
    expect(editor.contentDOM.querySelectorAll(".cm-language-symbol-method")).toHaveLength(2);
    showLanguageSymbols(editor, text, marks);
    expect(editor.contentDOM.querySelector(".cm-language-deprecated")).toBeNull();
  } finally { editor.destroy(); }
});


it("paints constants in warm neutral color and contextual keywords as keywords", async () => {
  const { resolveEditorTheme } = await import("../widgets/Editor/code/editorThemes");
  const { vsDarkColorScheme } = await import("../infra/theme/presets");
  const source = "LIMIT Property get";
  const editor = new EditorView({
    state: EditorState.create({ doc: source, extensions: [resolveEditorTheme(vsDarkColorScheme), languageSymbols] }),
    parent: document.body,
  });
  try {
    showLanguageSymbols(editor, source, [
      { from: 0, to: 5, kind: "constant" },
      { from: 6, to: 14, kind: "property" },
      { from: 15, to: 18, kind: "keyword" },
    ]);
    const color = (kind: string) => getComputedStyle(editor.contentDOM.querySelector(`.cm-language-symbol-${kind}`)!).color;
    expect(["#f1e7d2", "rgb(241, 231, 210)"]).toContain(color("constant"));
    expect(["#ffffff", "rgb(255, 255, 255)"]).toContain(color("property"));
    expect(color("keyword")).not.toBe(color("constant"));
    expect(resolvedSymbolAt(editor.state, 16)).toBeUndefined();
  } finally { editor.destroy(); }
});
