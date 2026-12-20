import type { EditorState } from "@codemirror/state";
import { kindClass, languageSymbols, type SymbolRange, type SymbolRole } from "./languageSymbols";

export interface DocumentationSymbol {
  spelling: string;
  kind: SymbolRole;
  /** UTF-16 offset of the name in the current document's actual declaration. */
  declarationAt?: number;
}

/**
 * Tie a header to the symbol the analyzer identified in the editor. Do not
 * guess when the spelling occurs twice or decorate arbitrary prose/samples.
 * This edits only text nodes in the already sanitized declaration.
 */
export function colorDocumentationSymbol(code: HTMLElement, symbol: DocumentationSymbol | undefined, state?: EditorState): void {
  if (!symbol?.spelling) return;
  const text = code.textContent ?? "";
  if (text.length > 16_384) return;
  const escaped = symbol.spelling.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = text.matchAll(new RegExp(
    String.raw`(?<![\p{ID_Continue}])${escaped}(?![\p{ID_Continue}])`, "gu",
  ));
  const match = matches.next().value;
  if (!match || !matches.next().done) return;
  const anchor = { from: match.index, to: match.index + match[0].length, kind: symbol.kind };
  const roles = state?.field(languageSymbols, false)?.ranges ?? [];
  const declaration = text.trimEnd();
  // LSP documentation is display text, not the original source. Only reuse
  // semantic ranges when the definition points into this document and the
  // complete displayed declaration matches that source text.
  const source = symbol.declarationAt === undefined ? undefined : symbol.declarationAt - anchor.from;
  const start = state && source !== undefined && source >= 0 && source + declaration.length <= state.doc.length
    && state.sliceDoc(source, source + declaration.length) === declaration ? source : undefined;
  const ranges = start === undefined ? [anchor] : roles.flatMap(({ from, to, kind }) =>
    start <= from && to <= start + declaration.length
      ? [{ from: from - start, to: to - start, kind }] : [],
  );
  colorRanges(code, ranges.sort((a, b) => a.from - b.from));
}

function colorRanges(code: HTMLElement, ranges: readonly SymbolRange[]): void {
  // A single semantic range may cross several lexical text spans.
  const cursor = code.ownerDocument.createTreeWalker(code, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node = cursor.nextNode(); node; node = cursor.nextNode()) nodes.push(node as Text);
  let index = 0;
  let offset = 0;
  for (const node of nodes) {
    const end = offset + node.length;
    let rest = node;
    let at = offset;
    while (index < ranges.length && ranges[index].from < end) {
      const { from, to, kind } = ranges[index];
      const left = Math.max(at, from);
      const right = Math.min(end, to);
      if (left < right) {
        const covered = rest.splitText(left - at);
        rest = covered.splitText(right - left);
        const mark = code.ownerDocument.createElement("span");
        mark.className = kindClass(kind);
        covered.replaceWith(mark);
        mark.append(covered);
        at = right;
      }
      if (to > end) break;
      index++;
    }
    offset = end;
  }
}
