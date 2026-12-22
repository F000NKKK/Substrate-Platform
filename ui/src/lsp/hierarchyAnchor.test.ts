import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { hierarchyAnchor, mapHierarchyAnchor } from "./hierarchyAnchor";

describe("hierarchy query anchor", () => {
  const state = EditorState.create({ doc: "fn target() {}\nfn other() {}" });
  const anchor = hierarchyAnchor(state, 5)!;
  const map = (change: { from: number; to?: number; insert: string }) => {
    const transaction = state.update({ changes: change });
    return mapHierarchyAnchor(anchor, transaction.changes, transaction.state);
  };
  it("maps the original symbol through actual editor transactions, independent of selection", () => {
    const result = map({ from: 0, insert: "// comment\n" });
    expect(result).toEqual({ ...anchor, from: anchor.from + 11, to: anchor.to + 11, offset: anchor.offset + 11 });
    const edit = state.update({ changes: { from: state.doc.length, insert: "\nfn use_target() {}" }, selection: { anchor: 0 } });
    expect(mapHierarchyAnchor(anchor, edit.changes, edit.state)).toEqual(anchor);
  });
  it("rejects deletion, replacement, partial edit and ambiguous token joins", () => {
    expect(map({ from: anchor.from, to: anchor.to, insert: "other" })).toBeUndefined();
    expect(map({ from: anchor.from, to: anchor.to, insert: "target" })).toBeUndefined();
    expect(map({ from: anchor.from + 1, insert: "X" })).toBeUndefined();
    expect(map({ from: anchor.from, insert: "X" })).toBeUndefined();
    expect(map({ from: anchor.to, insert: "X" })).toBeUndefined();
    expect(map({ from: anchor.from, insert: " " })?.text).toBe("target");
  });
});
