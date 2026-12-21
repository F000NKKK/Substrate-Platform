import { StateEffect, StateField, type Text } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import type { LspPosition, LspRange } from "./convert";

export interface LspDocumentHighlight {
  range: LspRange;
  /** LSP Text (1), Read (2), Write (3); absent is Text. */
  kind?: number;
}

const replaceHighlights = StateEffect.define<DecorationSet>();
export const documentHighlights = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (previous, tr) => {
    for (const effect of tr.effects) if (effect.is(replaceHighlights)) return effect.value;
    return tr.docChanged || tr.selection ? Decoration.none : previous;
  },
  provide: field => EditorView.decorations.from(field),
});

function exactOffset(doc: Text, pos: LspPosition | undefined): number | undefined {
  if (!pos || !Number.isSafeInteger(pos.line) || pos.line < 0 || pos.line >= doc.lines
      || !Number.isSafeInteger(pos.character) || pos.character < 0) return undefined;
  const line = doc.line(pos.line + 1);
  if (pos.character > line.length) return undefined;
  // A UTF-16 range must not divide a Unicode scalar into two surrogates.
  const unit = line.text.charCodeAt(pos.character);
  const previous = line.text.charCodeAt(pos.character - 1);
  if (unit >= 0xdc00 && unit <= 0xdfff && previous >= 0xd800 && previous <= 0xdbff) return undefined;
  return line.from + pos.character;
}

/** Never clamp malformed server ranges to a different source character. */
export function showDocumentHighlights(view: EditorView, result: readonly LspDocumentHighlight[] | null) {
  const doc = view.state.doc;
  const marks = (result ?? []).flatMap(item => {
    const from = exactOffset(doc, item?.range?.start);
    const to = exactOffset(doc, item?.range?.end);
    if (from === undefined || to === undefined || from >= to) return [];
    const kind = item.kind === 3 ? " cm-lsp-highlight-write" : "";
    return [Decoration.mark({ class: "cm-lsp-highlight" + kind }).range(from, to)];
  });
  view.dispatch({ effects: replaceHighlights.of(Decoration.set(marks, true)) });
}
