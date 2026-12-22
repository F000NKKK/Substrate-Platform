import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { documentSymbols, documentSymbolIcon } from "./documentSymbols";

const uri = "file:///test.ys";
const position = (line: number, character: number) => ({ line, character });
const range = (line: number, from: number, to: number) => ({ start: position(line, from), end: position(line, to) });
const doc = EditorState.create({ doc: "mod A {\n  😀 foo()\n}\n" }).doc;

describe("LSP document symbol normalization", () => {
  it("keeps hierarchy, exact UTF-16 offsets, detail and deprecation", () => {
    const symbols = documentSymbols(doc, uri, [{
      name: "A", kind: 2, range: { start: position(0, 0), end: position(2, 1) },
      selectionRange: range(0, 4, 5), children: [
        { name: "foo", kind: 12, detail: "()", range: range(1, 2, 10), selectionRange: range(1, 5, 8), tags: [1] },
      ],
    }]);
    expect(symbols).toMatchObject([{ name: "A", selectionFrom: 4, selectionTo: 5, children: [
      { name: "foo", kind: 12, selectionFrom: 13, selectionTo: 16, deprecated: true, detail: "()" },
    ] }]);
    expect(documentSymbolIcon(12)).toBe("function");
    expect(documentSymbolIcon(999)).toBe("text");
  });

  it("rejects malformed, split-surrogate, reversed and out-of-parent ranges", () => {
    const valid = { name: "foo", kind: 12, range: range(1, 2, 10), selectionRange: range(1, 5, 8) };
    const symbols = documentSymbols(doc, uri, [
      null, { ...valid, range: range(1, 10, 2) }, { ...valid, selectionRange: range(1, 3, 5) },
      { ...valid, range: range(100, 0, 1) }, { ...valid, selectionRange: range(1, 0, 1) },
      { ...valid, children: [{ ...valid, range: range(0, 0, 5), selectionRange: range(0, 4, 5) }] },
    ]);
    expect(symbols).toHaveLength(1);
    expect(symbols[0].children).toEqual([]);
  });

  it("preserves flat server results without inventing a hierarchy or navigating another file", () => {
    const item = { name: "foo", kind: 12, containerName: "A", location: { uri, range: range(1, 5, 8) } };
    expect(documentSymbols(doc, uri, [item, { ...item, location: { ...item.location, uri: "file:///other.ys" } }]))
      .toMatchObject([{ name: "foo", detail: "A", selectionFrom: 13, children: [] }]);
    expect(documentSymbols(doc, uri, null)).toEqual([]);
  });
});

it("merges only a source-backed signature at its exact UTF-16 name selection", () => {
  const source = "😀 Compute Compute(Compute input)";
  const doc = EditorState.create({ doc: source }).doc;
  const name = "Compute";
  const from = source.indexOf(name, source.indexOf(name) + 1);
  const selected = range(0, from, from + name.length);
  const full = { name, kind: 12, range: range(0, 0, source.length), selectionRange: selected };
  const signature = source.slice(3);
  const variants = documentSymbols(doc, uri, [
    { ...full, detail: signature },
    { ...full, detail: "Compute(Other input)" },
    { ...full, detail: "Compute" },
    { ...full, containerName: "Compute", location: { uri, range: selected } },
    // The selection has to be the symbol name, not merely a range nearby.
    { ...full, detail: signature, selectionRange: range(0, 3, 5) },
  ]);
  expect(variants.map(s => s.detailNameOffset)).toEqual([8, undefined, 0, undefined, undefined]);
});
