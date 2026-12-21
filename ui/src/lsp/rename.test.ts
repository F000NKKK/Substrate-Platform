import { describe, expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { renamePlaceholder, renameWorkspaceEdit, type RenameBuffer } from "./rename";
import { uriFromPath } from "./uri";

const range = (start: number, end: number) => ({start:{line:0,character:start},end:{line:0,character:end}});
const edit = (start: number, end: number, newText: string) => ({range:range(start,end), newText});
const uri = uriFromPath("/work/é #.ys");
function buffer(text: string, version: number, readOnly = false): RenameBuffer {
  const parent = document.body.appendChild(document.createElement("div"));
  const view = new EditorView({ parent,state:EditorState.create({doc:text,extensions:[EditorState.readOnly.of(readOnly)]}) });
  return { view, doc:view.state.doc, version };
}

describe("workspace rename conversion", () => {
  it("uses versioned document changes and exact UTF-16 boundaries", () => {
    const b = buffer("😀 x + x", 4);
    try {
      const result = renameWorkspaceEdit({documentChanges:[{textDocument:{uri,version:4},edits:[edit(7,8,"value"),edit(3,4,"value")]}], changes: {[uri]: [edit(0,2,"wrong")]}},new Map([[uri,b]]));
      expect(result?.length).toBe(1);
      expect(b.view.state.doc.toString()).toBe("😀 x + x");
      b.view.dispatch({changes:result![0].changes});
      expect(b.view.state.doc.toString()).toBe("😀 value + value");
    } finally { b.view.destroy(); }
  });

  it("reads legacy changes and validates prepareRename range or placeholder", () => {
    const b = buffer("abc",1);
    try {
      expect(renamePlaceholder(b.doc,{range:range(0,3),placeholder:"symbol"})).toBe("symbol");
      expect(renamePlaceholder(b.doc,range(0,2))).toBe("ab");
      expect(renamePlaceholder(b.doc,{defaultBehavior:true},"abc")).toBe("abc");
      expect(renamePlaceholder(b.doc,range(0,99))).toBeUndefined();
      expect(renameWorkspaceEdit({changes:{[uri]:[edit(0,3,"name")]}},new Map([[uri,b]]))?.[0].changes).toEqual([{from:0,to:3,insert:"name"}]);
    } finally { b.view.destroy(); }
  });

  it("rejects stale versions, closed documents, read-only targets, file operations and invalid ranges without changing any buffer", () => {
    const b = buffer("😀 abc",3), other = buffer("abc",1,true);
    const uri2 = uriFromPath("/work/b.rs");
    const buffers = new Map([[uri,b],[uri2,other]]);
    try {
      const cases = [
        {documentChanges:[{textDocument:{uri,version:2},edits:[edit(3,6,"xyz")]}]},
        {changes:{[uri]:[edit(3,6,"xyz")],"file:///work/closed.rs":[edit(0,1,"x")]}},
        {changes:{[uri2]:[edit(0,1,"x")]}},
        {documentChanges:[{kind:"rename",oldUri:uri,newUri:uri2}]},
        {changes:{[uri]:[edit(1,2,"x")]}},
        {changes:{[uri]:[edit(3,6,"x"),edit(4,5,"y")]}},
        {changes:{[uri]:[edit(3,99,"x")]}},
      ];
      for (const test of cases) expect(() => renameWorkspaceEdit(test,buffers)).toThrow();
      expect(b.view.state.doc.toString()).toBe("😀 abc");
      expect(other.view.state.doc.toString()).toBe("abc");
    } finally { b.view.destroy();other.view.destroy(); }
  });

  it("rejects a changed snapshot and supports two open writable files", () => {
    const a=buffer("x",1), b=buffer("x",2), uri2=uriFromPath("/work/other.ys");
    try {
      const buffers = new Map([[uri,a],[uri2,b]]);
      const response={documentChanges:[{textDocument:{uri,version:1},edits:[edit(0,1,"y")]},{textDocument:{uri:uri2,version:2},edits:[edit(0,1,"y")]}]};
      expect(renameWorkspaceEdit(response,buffers)?.length).toBe(2);
      b.view.dispatch({changes:{from:0,to:1,insert:"z"}});
      expect(()=>renameWorkspaceEdit(response,buffers)).toThrow();
      expect(a.view.state.doc.toString()).toBe("x");
    } finally { a.view.destroy();b.view.destroy(); }
  });
});
