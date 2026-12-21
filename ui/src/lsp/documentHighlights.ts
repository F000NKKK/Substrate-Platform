import { StateEffect, StateField, type Text } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { validUtf16Boundary, type LspPosition, type LspRange } from "./convert";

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
  return validUtf16Boundary(line.text, pos.character) ? line.from + pos.character : undefined;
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
