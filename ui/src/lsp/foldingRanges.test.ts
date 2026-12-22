import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { foldingRangeOffsets } from "./foldingRanges";

describe("LSP folding ranges", () => {
  it("uses precise UTF-16 boundaries, rejects bad ranges and defaults missing columns", () => {
    const doc = EditorState.create({ doc: "a {\n b\n}\n💡 {\n c\n}" }).doc;
    const ranges = foldingRangeOffsets(doc, [
      { startLine: 0, startCharacter: 3, endLine: 2, endCharacter: 0 },
      { startLine: 3, startCharacter: 1, endLine: 5 },
      { startLine: 99, endLine: 100 },
      { startLine: 4, endLine: 4 },
    ]);
    expect([...ranges.values()]).toEqual([{ from: 3, to: 7 }]);
    expect([...foldingRangeOffsets(doc, [{ startLine: 3, endLine: 5 }]).values()])
      .toEqual([{ from: doc.line(4).to, to: doc.line(6).to }]);
  });

  it("prefers outer ranges and drops crossing ranges", () => {
    const doc = EditorState.create({ doc: "a{\nb{\nc\n}\n}\nd\ne" }).doc;
    const ranges = foldingRangeOffsets(doc, [
      { startLine: 1, endLine: 5 },
      { startLine: 0, endLine: 3 },
      { startLine: 0, endLine: 4 },
      { startLine: 1, endLine: 3 },
    ]);
    expect([...ranges.values()]).toEqual([
      { from: doc.line(1).to, to: doc.line(5).to },
      { from: doc.line(2).to, to: doc.line(4).to },
    ]);
  });
});
