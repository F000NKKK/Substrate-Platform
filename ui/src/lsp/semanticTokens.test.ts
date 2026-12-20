import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { lspSemanticRanges, semanticLegend } from "./semanticTokens";

describe("LSP semantic tokens", () => {
  it("uses explicit server roles and UTF-16 offsets on each relative row", () => {
    const doc = Text.of(["🧪Reader reader", "    Reader"]);
    const legend = ["struct", "variable", "unknown"];
    expect(lspSemanticRanges(doc, legend, [0,2,6,0,0, 0,7,6,1,0, 1,4,6,0,0])).toEqual([
      {from: 2, to: 8, kind: "type"},
      {from: 9, to: 15, kind: "variable"},
      {from: 20, to: 26, kind: "type"},
    ]);
    expect(lspSemanticRanges(doc, legend, [0,2,6,2,0])).toEqual([]);
  });

  it("ignores unsupported servers and malformed ranges", () => {
    expect(semanticLegend({})).toBeUndefined();
    expect(semanticLegend({semanticTokensProvider: {full: true, legend: {tokenTypes: ["enumMember"]}}})).toEqual(["enumMember"]);
    const doc = Text.of(["Reader"]);
    expect(lspSemanticRanges(doc, ["class"], [0,1,8,0,0])).toEqual([]);
    expect(lspSemanticRanges(doc, ["class"], [0,1,2,0])).toEqual([]);
  });
});
