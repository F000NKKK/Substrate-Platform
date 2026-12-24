import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { lspSemanticRanges as decode, semanticLegend, semanticTokenClientCapability } from "./semanticTokens";

const lspSemanticRanges = (doc: Text, types: readonly string[], data: readonly number[]) =>
  decode(doc, { tokenTypes: types, tokenModifiers: [] }, data);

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
    expect(semanticLegend({semanticTokensProvider: {full: true, legend: {tokenTypes: ["enumMember"]}}})).toEqual({ tokenTypes: ["enumMember"], tokenModifiers: [] });
    const doc = Text.of(["Reader"]);
    expect(lspSemanticRanges(doc, ["class"], [0,1,8,0,0])).toEqual([]);
    expect(lspSemanticRanges(doc, ["class"], [0,1,2,0])).toEqual([]);
  });
});

it("preserves explicit constants and lifetimes without treating readonly locals as constants", () => {
  const doc = Text.of(["LIMIT value 'a OTHER"]);
  const types = ["constant", "variable", "lifetime", "const"];
  expect(lspSemanticRanges(doc, types, [0,0,5,0,1, 0,6,5,1,1, 0,6,2,2,0, 0,3,5,3,0])).toEqual([
    { from: 0, to: 5, kind: "constant" },
    { from: 6, to: 11, kind: "variable" },
    { from: 12, to: 14, kind: "lifetime" },
    { from: 15, to: 20, kind: "constant" },
  ]);
});


it("advertises renderer support but decodes a server's independent legend ordering", () => {
  const support = semanticTokenClientCapability();
  expect(support.tokenTypes).toContain("method");
  expect(support.tokenTypes).toContain("parameter");
  const legend = semanticLegend({ semanticTokensProvider: {
    full: true, legend: { tokenTypes: ["parameter", "newServerToken", "method"] },
  } })!;
  expect(legend.tokenTypes).toEqual(["parameter", "newServerToken", "method"]);
  expect(decode(Text.of(["a X f"]), legend, [0,0,1,0,0, 0,2,1,1,0, 0,2,1,2,0])).toEqual([
    { from: 0, to: 1, kind: "parameter" },
    { from: 4, to: 5, kind: "method" },
  ]);
});


it("maps server-provided decorator and attribute roles without inspecting spelling", () => {
  const doc = Text.of(["[Service] [Provide] [Mystery]"]);
  expect(semanticTokenClientCapability().tokenTypes).toContain("decorator");
  expect(lspSemanticRanges(doc, ["attribute", "variable", "decorator"], [0,1,7,2,0, 0,10,7,0,0, 0,10,7,1,0])).toEqual([
    {from: 1, to: 8, kind: "decorator"},
    {from: 11, to: 18, kind: "decorator"},
    {from: 21, to: 28, kind: "variable"},
  ]);
});


it("keeps macros separate from functions and types using only the advertised legend", () => {
  const doc = Text.of(["render! render Shape"]);
  expect(semanticTokenClientCapability().tokenTypes).toContain("macro");
  expect(lspSemanticRanges(doc, ["macro", "function", "type"], [0,0,6,0,0, 0,8,6,1,0, 0,7,5,2,0])).toEqual([
    {from: 0, to: 6, kind: "macro"},
    {from: 8, to: 14, kind: "method"},
    {from: 15, to: 20, kind: "type"},
  ]);
});


it("reads deprecation from the server modifier order and rejects split Unicode ranges", () => {
  const legend = semanticLegend({ semanticTokensProvider: {
    full: true, legend: {
      tokenTypes: ["method", "variable"],
      tokenModifiers: ["readonly", "custom", "deprecated"],
    },
  } })!;
  const doc = Text.of(["💡Old Fresh"]);
  expect(decode(doc, legend, [0,2,3,0,4, 0,4,5,1,1])).toEqual([
    { from: 2, to: 5, kind: "method", deprecated: true },
    { from: 6, to: 11, kind: "variable" },
  ]);
  expect(decode(doc, legend, [0,1,1,0,4])).toEqual([]);
  expect(decode(doc, legend, [0,2,3,0,-1])).toEqual([]);
});

it("keeps generic parameters independent from concrete types and macro tokens", () => {
  const doc = Text.of(["T Box Expand T"]);
  for (const [legend, indexes] of [
    [["typeParameter", "type", "macro"], [0, 1, 2]],
    [["macro", "struct", "typeParameter"], [2, 1, 0]],
  ] as const) {
    expect(lspSemanticRanges(doc, legend, [0,0,1,indexes[0],0, 0,2,3,indexes[1],0, 0,4,6,indexes[2],0, 0,7,1,indexes[0],0])).toEqual([
      {from: 0, to: 1, kind: "type_parameter"},
      {from: 2, to: 5, kind: "type"},
      {from: 6, to: 12, kind: "macro"},
      {from: 13, to: 14, kind: "type_parameter"},
    ]);
  }
});

it("keeps labels distinct from values with the same spelling", () => {
  expect(lspSemanticRanges(Text.of(["finish finish"]), ["variable", "label"], [0,0,6,0,0, 0,7,6,1,0])).toEqual([
    {from: 0, to: 6, kind: "variable"},
    {from: 7, to: 13, kind: "label"},
  ]);
});

it("decodes contextual keywords separately from ordinary identifiers and constants", () => {
  const doc = Text.of(["get field LIMIT get"]);
  expect(semanticTokenClientCapability().tokenTypes).toContain("keyword");
  expect(lspSemanticRanges(doc, ["constant", "keyword", "variable"], [0,0,3,1,0, 0,4,5,1,0, 0,6,5,0,1, 0,6,3,2,0])).toEqual([
    {from: 0, to: 3, kind: "keyword"},
    {from: 4, to: 9, kind: "keyword"},
    {from: 10, to: 15, kind: "constant"},
    {from: 16, to: 19, kind: "variable"},
  ]);
});
