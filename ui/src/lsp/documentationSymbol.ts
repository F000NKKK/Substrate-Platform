import type { EditorState } from "@codemirror/state";
import { kindClass, languageSymbols, type SymbolRange, type SymbolRole } from "./languageSymbols";

export interface DeclarationSource {
  state: EditorState;
  offset: number;
}

export interface DocumentationSymbol {
  spelling: string;
  kind: SymbolRole;
  deprecated?: boolean;
  /** A definition response from the language server, if supplied. */
  source?: DeclarationSource;
  /** Actual LSP label detail following the name, not a parsed signature. */
  labelSuffix?: string;
}

interface SemanticIndex {
  sorted: SymbolRange[];
  byName: Map<string, SymbolRange[]>;
}
const indexes = new WeakMap<readonly SymbolRange[], SemanticIndex>();

function semanticIndex(state: EditorState): SemanticIndex | undefined {
  const ranges = state.field(languageSymbols, false)?.ranges;
  if (!ranges?.length) return;
  let index = indexes.get(ranges);
  if (!index) {
    const sorted = [...ranges].sort((a, b) => a.from - b.from || a.to - b.to || a.kind.localeCompare(b.kind));
    const byName = new Map<string, SymbolRange[]>();
    for (const range of sorted) {
      const key = range.kind + "\0" + state.sliceDoc(range.from, range.to);
      const group = byName.get(key);
      if (group) group.push(range);
      else byName.set(key, [range]);
    }
    index = { sorted, byName };
    indexes.set(ranges, index);
  }
  return index;
}

function lowerBound(ranges: readonly SymbolRange[], from: number): number {
  let lo = 0, hi = ranges.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ranges[mid].from < from) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function relativeRoles(state: EditorState, start: number, declaration: string): SymbolRange[] | undefined {
  if (start < 0 || start + declaration.length > state.doc.length
      || state.sliceDoc(start, start + declaration.length) !== declaration) return;
  const ranges = semanticIndex(state)?.sorted ?? [];
  const result: SymbolRange[] = [];
  const end = start + declaration.length;
  for (let i = lowerBound(ranges, start); i < ranges.length && ranges[i].from < end; i++) {
    const { from, to, kind, deprecated } = ranges[i];
    if (to <= end) result.push({ from: from - start, to: to - start, kind, ...(deprecated ? { deprecated: true } : {}) });
  }
  return result;
}

/** Only copy actual analyzer roles from a verbatim source header. A completion
 * has no standard LSP definition location; for it, consider only matching
 * semantic tokens in open documents belonging to the same server session.
 * Disagreeing matches must never pick a declaration by coincidence. */
export function documentationRoles(
  text: string, symbol: DocumentationSymbol, sources: readonly EditorState[] = [],
): readonly SymbolRange[] {
  const declaration = text.trimEnd();
  if (!symbol.spelling || declaration.length > 16_384) return [];
  const escaped = symbol.spelling.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = [...declaration.matchAll(new RegExp(
    String.raw`(?<![\p{ID_Continue}])${escaped}(?![\p{ID_Continue}])`, "gu",
  ))].map((match) => ({ from: match.index, to: match.index + match[0].length, kind: symbol.kind, ...(symbol.deprecated ? { deprecated: true } : {}) }));
  // The protocol supplies label + suffix as separate fields. If their
  // concatenation is the end of the header, its offset is unambiguous.
  const label = symbol.labelSuffix === undefined ? undefined : symbol.spelling + symbol.labelSuffix.trimEnd();
  const labelAt = label && declaration.endsWith(label) ? declaration.length - label.length : undefined;
  const anchors = labelAt === undefined ? matches : matches.filter(({ from }) => from === labelAt);
  const candidates: SymbolRange[][] = [];
  if (symbol.source) {
    for (const anchor of anchors) {
      const roles = relativeRoles(symbol.source.state, symbol.source.offset - anchor.from, declaration);
      if (roles?.some(({ from, to, kind }) => from === anchor.from && to === anchor.to && kind === anchor.kind)) {
        candidates.push(roles);
      }
    }
  } else {
    for (const state of sources) {
      const roles = semanticIndex(state)?.byName.get(symbol.kind + "\0" + symbol.spelling) ?? [];
      for (const token of roles) {
        for (const anchor of anchors) {
          const matching = relativeRoles(state, token.from - anchor.from, declaration);
          if (matching?.length) candidates.push(matching);
        }
      }
    }
  }
  if (candidates.length && candidates.every((candidate) =>
    candidate.length === candidates[0].length && candidate.every((range, index) => {
      const first = candidates[0][index];
      return range.from === first.from && range.to === first.to && range.kind === first.kind && !!range.deprecated === !!first.deprecated;
    }))) return candidates[0].map(range => symbol.deprecated && anchors.some(anchor =>
      anchor.from === range.from && anchor.to === range.to && anchor.kind === range.kind)
      ? { ...range, deprecated: true } : range);
  return anchors.length === 1 ? anchors : [];
}

/** This edits only text nodes in the already sanitized declaration. */
export function colorDocumentationSymbol(code: HTMLElement, symbol: DocumentationSymbol | undefined, sources?: readonly EditorState[]): void {
  if (!symbol) return;
  colorDocumentationRanges(code, documentationRoles(code.textContent ?? "", symbol, sources));
}

export function colorDocumentationRanges(code: HTMLElement, ranges: readonly SymbolRange[]): void {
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
      const { from, to, kind, deprecated } = ranges[index];
      const left = Math.max(at, from);
      const right = Math.min(end, to);
      if (left < right) {
        const covered = rest.splitText(left - at);
        rest = covered.splitText(right - left);
        const mark = code.ownerDocument.createElement("span");
        mark.className = kindClass(kind, deprecated);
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
