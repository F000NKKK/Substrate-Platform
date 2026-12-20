import { kindClass, type SymbolRole } from "./languageSymbols";

export interface DocumentationSymbol {
  spelling: string;
  kind: SymbolRole;
}

/**
 * Tie a header to the symbol the analyzer identified in the editor. Do not
 * guess when the spelling occurs twice or decorate arbitrary prose/samples.
 * This edits only text nodes in the already sanitized declaration.
 */
export function colorDocumentationSymbol(code: HTMLElement, symbol: DocumentationSymbol | undefined): void {
  if (!symbol?.spelling) return;
  const text = code.textContent ?? "";
  const escaped = symbol.spelling.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = text.matchAll(new RegExp(
    String.raw`(?<![\p{ID_Continue}])${escaped}(?![\p{ID_Continue}])`, "gu",
  ));
  const match = matches.next().value;
  if (!match || !matches.next().done) return;
  let from = match.index;
  let to = from + match[0].length;
  // A syntax highlighter may split a spelling into adjacent tagged nodes.
  // Collect the original nodes first so splitting doesn't affect traversal.
  const cursor = code.ownerDocument.createTreeWalker(code, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node = cursor.nextNode(); node; node = cursor.nextNode()) nodes.push(node as Text);
  for (const node of nodes) {
    const length = node.length;
    const start = Math.max(0, from);
    const end = Math.min(length, to);
    if (start < end) {
      const covered = node.splitText(start);
      covered.splitText(end - start);
      const mark = code.ownerDocument.createElement("span");
      mark.className = kindClass(symbol.kind);
      covered.replaceWith(mark);
      mark.append(covered);
    }
    from -= length;
    to -= length;
    if (to <= 0) break;
  }
}
