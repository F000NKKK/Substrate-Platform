import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { exactPositionOffset, type LspRange } from "./convert";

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



/** Never clamp malformed server ranges to a different source character. */
export function showDocumentHighlights(view: EditorView, result: readonly LspDocumentHighlight[] | null) {
  const { doc, selection } = view.state;
  const marks = (result ?? []).flatMap(item => {
    const from = exactPositionOffset(doc, item?.range?.start);
    const to = exactPositionOffset(doc, item?.range?.end);
    if (from === undefined || to === undefined || from >= to) return [];
    return [{ from, to, kind: item.kind }];
  });
  // An arbitrary substring selection is not a symbol. Only display semantic
  // matches for a nonempty selection when the server confirms its exact range.
  const selected = selection.main;
  const confirmed = selected.empty || marks.some(mark => mark.from === selected.from && mark.to === selected.to);
  const decorations = confirmed ? marks.map(({ from, to, kind }) =>
    Decoration.mark({ class: kind === 3 ? "cm-lsp-highlight cm-lsp-highlight-write" : "cm-lsp-highlight" }).range(from, to)) : [];
  view.dispatch({ effects: replaceHighlights.of(Decoration.set(decorations, true)) });
}
