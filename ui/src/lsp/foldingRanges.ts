import { foldService } from "@codemirror/language";
import { Prec, StateEffect, StateField, type Text } from "@codemirror/state";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import { exactPositionOffset } from "./convert";

type Range = { from: number; to: number };
type Ranges = ReadonlyMap<number, Range>;
const empty: Ranges = new Map();
const replaceRanges = StateEffect.define<Ranges>();
const rangesField = StateField.define<Ranges>({
  create: () => empty,
  update(previous, tr) {
    if (tr.docChanged) return empty;
    for (const effect of tr.effects) if (effect.is(replaceRanges)) return effect.value;
    return previous;
  },
});

function at(doc: Text, line: unknown, column: unknown): number | undefined {
  if (typeof line !== "number" || !Number.isSafeInteger(line) || line < 0 || line >= doc.lines) return undefined;
  const character = column === undefined ? doc.line(line + 1).length : column;
  if (typeof character !== "number") return undefined;
  return exactPositionOffset(doc, { line, character });
}

/** Use exact LSP coordinates and reject crossing intervals. */
export function foldingRangeOffsets(doc: Text, result: unknown): Ranges {
  const candidates: Range[] = [];
  if (!Array.isArray(result)) return empty;
  for (const raw of result) {
    if (!raw || typeof raw !== "object") continue;
    const from = at(doc, raw.startLine, raw.startCharacter);
    const to = at(doc, raw.endLine, raw.endCharacter);
    if (from === undefined || to === undefined || from >= to || doc.lineAt(from).number >= doc.lineAt(to).number) continue;
    candidates.push({ from, to });
  }
  candidates.sort((a, b) => a.from - b.from || b.to - a.to);
  const stack: Range[] = [], selected = new Map<number, Range>();
  for (const range of candidates) {
    while (stack.length && stack[stack.length - 1].to <= range.from) stack.pop();
    const parent = stack[stack.length - 1];
    if (parent && range.to > parent.to) continue;
    const lineStart = doc.lineAt(range.from).from;
    if (!selected.has(lineStart)) selected.set(lineStart, range);
    stack.push(range);
  }
  return selected;
}

export const lspFolding = [rangesField, Prec.high(foldService.of((state, from, to) => {
  const range = state.field(rangesField, false)?.get(from);
  return range && range.from <= to && range.to > to ? range : null;
}))];

export function showFoldingRanges(view: EditorView, result: unknown) {
  view.dispatch({ effects: replaceRanges.of(foldingRangeOffsets(view.state.doc, result)) });
}

export function foldingRangesChanged(update: ViewUpdate): boolean {
  return update.startState.field(rangesField, false) !== update.state.field(rangesField, false);
}
