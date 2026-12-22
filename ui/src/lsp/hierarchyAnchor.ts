import type { ChangeDesc, EditorState } from "@codemirror/state";

/** An authored token, not a cursor: edits to its contents require a new explicit query. */
export interface HierarchyAnchor { readonly from: number; readonly to: number; readonly offset: number; readonly text: string }
export function hierarchyAnchor(state: EditorState, offset: number): HierarchyAnchor | undefined {
  const word = state.wordAt(offset);
  return word && word.from < word.to ? { from: word.from, to: word.to, offset, text: state.doc.sliceString(word.from, word.to) } : undefined;
}
export function mapHierarchyAnchor(anchor: HierarchyAnchor, changes: ChangeDesc, state: EditorState): HierarchyAnchor | undefined {
  let touched = false;
  changes.iterChangedRanges((from, to) => {
    if (from === to ? anchor.from < from && from < anchor.to : from < anchor.to && to > anchor.from) touched = true;
  });
  if (touched) return undefined;
  const from = changes.mapPos(anchor.from, 1), to = changes.mapPos(anchor.to, -1);
  if (from >= to || state.doc.sliceString(from, to) !== anchor.text) return undefined;
  const word = state.wordAt(from);
  if (!word || word.from !== from || word.to !== to) return undefined;
  return { ...anchor, from, to, offset: from + anchor.offset - anchor.from };
}
