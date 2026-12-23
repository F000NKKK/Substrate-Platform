import { ensureSyntaxTree } from "@codemirror/language";
import type { ChangeSet, EditorState } from "@codemirror/state";
import type { ViewUpdate } from "@codemirror/view";
import { getStyleTags, tags } from "@lezer/highlight";

export interface BraceScope { from: number; to: number }

/** A genuine typed close brace, including CodeMirror's overtyping of a
 * previously auto-closed brace and its own leading-indent correction. */
export function typedClosingBrace(update: ViewUpdate): number | undefined {
  const { state, startState } = update;
  if (!update.docChanged || !update.transactions.some(tr => tr.isUserEvent("input.type") && !tr.isUserEvent("input.type.compose"))
    || startState.selection.ranges.length !== 1 || !startState.selection.main.empty
    || state.selection.ranges.length !== 1 || !state.selection.main.empty) return;
  const pos = state.selection.main.head;
  if (pos < 1 || state.doc.sliceString(pos - 1, pos) !== "}") return;
  let typed = false, unrelated = false;
  update.changes.iterChanges((fromA, toA, fromB, toB) => {
    const old = startState.doc.sliceString(fromA, toA);
    const inserted = state.doc.sliceString(fromB, toB);
    // The local indent-on-input filter may include leading spaces/tabs in
    // this same transaction. It is not a second typed character.
    if (!typed && toB === pos && /^[ \t]*}$/.test(inserted) && /^[ \t]*}?$/.test(old)
      && fromA <= startState.selection.main.head && toA <= startState.selection.main.head + 1) typed = true;
    else if (!(/^[ \t]*$/.test(old) && /^[ \t]*$/.test(inserted)
      && state.doc.lineAt(fromB).number === state.doc.lineAt(pos).number && toB < pos)) unrelated = true;
  });
  return typed && !unrelated ? pos : undefined;
}

/** Use the active language's syntax tags, not a local guess about the
 * language's comment or string delimiters. A parser that hasn't reached
 * this position cannot authorize formatting a possibly non-code brace. */
export function closingBraceScope(state: EditorState, pos: number): BraceScope | undefined {
  if (pos < 1 || state.doc.sliceString(pos - 1, pos) !== "}") return;
  const tree = ensureSyntaxTree(state, pos);
  if (!tree) return;
  function codeBrace(at: number): boolean {
    for (let node = tree!.resolveInner(at, 1); node; node = node.parent!) {
      if (node.type.isError) return false;
      if (getStyleTags(node)?.tags.some(tag => [tags.comment, tags.string, tags.character, tags.regexp].some(excluded => tag.set.includes(excluded)))) return false;
    }
    return true;
  }
  if (!codeBrace(pos - 1)) return;

  // Scan the text backwards by chunks, considering only curly braces in
  // code. This also handles stream grammars whose braces aren't tagged.
  const iter = state.doc.iterRange(pos - 1, 0);
  let depth = 1, end = pos - 1;
  while (!iter.next().done) {
    const part = iter.value;
    end -= part.length;
    for (let i = part.length - 1; i >= 0; i--) {
      const ch = part[i];
      if ((ch !== "{" && ch !== "}") || !codeBrace(end + i)) continue;
      if (ch === "}") depth++;
      else if (--depth === 0) {
        const brace = end + i, line = state.doc.lineAt(brace);
        // If the opening brace is on a line by itself, its indentation
        // belongs to the block. The preceding declaration otherwise doesn't.
        const from = /^[ \t]*$/.test(state.doc.sliceString(line.from, brace)) ? line.from : brace;
        return { from, to: pos };
      }
    }
  }
}

/** The entire response is discarded if even one effective edit lies outside
 * the closed scope. Refine coarse replacements before checking this. */
export function confinedToBrace(changes: ChangeSet, scope: BraceScope): boolean {
  let confined = true;
  changes.iterChanges((from, to) => { if (from < scope.from || to > scope.to || from >= scope.to) confined = false; });
  return confined;
}
