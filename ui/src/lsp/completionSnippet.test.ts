import { nextSnippetField } from "@codemirror/autocomplete";
import { history, undo, undoDepth } from "@codemirror/commands";
import { EditorState, Text } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(), emit: vi.fn(() => Promise.resolve()) }));

import { toCompletions, type LspCompletionItem } from "./convert";
import { snippetTemplate } from "./snippetTemplate";

const range = (start: number, end: number) => ({
  start: { line: 0, character: start }, end: { line: 0, character: end },
});
const source = "fn main() { MapOld }";
const item: LspCompletionItem = {
  label: "HashMap",
  insertTextFormat: 2,
  textEdit: {
    range: range(12, 18),
    newText: "HashMap::from(\"${2:second}\", \"${1:first}\")$0",
  },
  additionalTextEdits: [{ range: range(0, 0), newText: "use std::collections::HashMap;\n" }],
};

function apply(view: EditorView, entry = item, from = 12, cursor = 15) {
  const result = toCompletions(view.state.doc, [entry], from, cursor);
  const option = result.options[0];
  expect(option).toBeDefined();
  if (typeof option.apply !== "function") throw new Error("Missing snippet");
  option.apply(view, option, result.from, cursor);
  return option;
}

function selections(view: EditorView) {
  return view.state.selection.ranges.map(range => view.state.doc.sliceString(range.from, range.to));
}

describe("LSP snippet completions", () => {
  it("orders stops by LSP rank rather than source position", () => {
    const render = (text: string) => {
      const parsed = snippetTemplate(text)!;
      return parsed.restore(parsed.template);
    };
    expect(render("x(${2:second}, ${1:first})$0")).toBe("x(${2:second}, ${1:first})${3}");
    expect(render("${9:name} = $9;")).toBe("${1:name} = ${1:name};${2}");
    expect(render("plain text")).toBe("plain text${1}");
    expect(render("fn f() { $0 }")).toBe("fn f() { ${1} }");
    expect(render("\\${literal} $0")).toBe("${literal} ${1}");
  });

  it("applies the import and snippet atomically, navigates $0 last, and undoes both", () => {
    const view = new EditorView({
      state: EditorState.create({doc: source, selection: {anchor: 15}, extensions: history()}),
    });
    try {
      apply(view);
      expect(view.state.doc.toString()).toBe('use std::collections::HashMap;\nfn main() { HashMap::from("second", "first") }');
      expect(selections(view)).toEqual(["first"]);
      expect(nextSnippetField(view)).toBe(true);
      expect(selections(view)).toEqual(["second"]);
      expect(nextSnippetField(view)).toBe(true);
      expect(view.state.selection.main.empty).toBe(true);
      expect(view.state.selection.main.head).toBe(view.state.doc.length - 2);
      expect(nextSnippetField(view)).toBe(false);
      expect(undoDepth(view.state)).toBe(1);
      expect(undo(view)).toBe(true);
      expect(view.state.doc.toString()).toBe(source);
      expect(undoDepth(view.state)).toBe(0);
    } finally { view.destroy(); }
  });

  it("selects repeated tab stops together and leaves an implicit final stop", () => {
    const view = new EditorView({
      state: EditorState.create({doc:"old", selection:{anchor:3}, extensions:EditorState.allowMultipleSelections.of(true)}),
    });
    try {
      apply(view,{label:"repeat",insertTextFormat:2,insertText:"${1:name} = $1;"},0,3);
      expect(view.state.doc.toString()).toBe("name = name;");
      expect(selections(view)).toEqual(["name","name"]);
      expect(nextSnippetField(view)).toBe(true);
      expect(view.state.selection.main.head).toBe(view.state.doc.length);
    } finally { view.destroy(); }
  });

  it("omits choices, variables, transforms, nested and incomplete placeholders", () => {
    const snippets = ["${1|one,two|}", "${TM_SELECTED_TEXT}", "${1/foo/bar/}", "${1:${2:inner}}", "${1:unfinished", "${1:x} ${1:y}"];
    const items = snippets.map((insertText,index):LspCompletionItem=>({label:"bad"+index,insertText,insertTextFormat:2}));
    expect(toCompletions(Text.of(["old"]),items,0,3).options).toEqual([]);
  });

  it("rejects stale and overlapping companion edits and respects editor filters", () => {
    const view = new EditorView({
      state: EditorState.create({doc:source,selection:{anchor:15},extensions:EditorState.changeFilter.of(tr =>
        tr.startState.doc.toString().startsWith("use ") || !tr.newDoc.toString().startsWith("use "))}),
    });
    try {
      const bad={...item,additionalTextEdits:[{range:range(13,14),newText:"unsafe"}]};
      expect(toCompletions(view.state.doc,[bad],12,15).options).toEqual([]);
      const chosen=apply(view);
      expect(view.state.doc.toString()).toBe(source);
      view.dispatch({changes:{from:0,insert:"pub "}});
      if(typeof chosen.apply==="function")chosen.apply(view,chosen,12,15);
      expect(view.state.doc.toString()).toBe("pub "+source);
    } finally { view.destroy(); }
  });
});
