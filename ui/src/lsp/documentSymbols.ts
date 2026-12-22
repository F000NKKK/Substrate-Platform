import type { Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { SymbolKind } from "../widgets/SymbolIcon";
import { exactPositionOffset, type LspRange } from "./convert";
import { pathFromUri, uriFromPath } from "./uri";

export interface DocumentSymbol {
  readonly name: string;
  readonly detail?: string;
  /** UTF-16 offset of the exact selected name in an authored detail. */
  readonly detailNameOffset?: number;
  /** Standard LSP SymbolKind number, preserved even for unknown kinds. */
  readonly kind: number;
  readonly deprecated: boolean;
  readonly from: number;
  readonly to: number;
  readonly selectionFrom: number;
  readonly selectionTo: number;
  readonly children: readonly DocumentSymbol[];
}

export type DocumentSymbolProvider = (view: EditorView, signal: AbortSignal) =>
  Promise<readonly DocumentSymbol[] | undefined>;

interface WireSymbol {
  name?: unknown;
  detail?: unknown;
  kind?: unknown;
  tags?: unknown;
  deprecated?: unknown;
  range?: LspRange;
  selectionRange?: LspRange;
  location?: { uri?: unknown; range?: LspRange };
  containerName?: unknown;
  children?: unknown;
}

function offsets(doc: Text, range: LspRange | undefined) {
  const from = exactPositionOffset(doc, range?.start), to = exactPositionOffset(doc, range?.end);
  return from === undefined || to === undefined || from > to ? undefined : { from, to };
}

/** A full authored signature may repeat the name in the outline. Only merge
 * it when the detail actually matches the document around its selection;
 * opaque server descriptions and flat container names remain separate. */
function authoredNameOffset(doc: Text, detail: string, name: string,
  range: { from: number; to: number }, selection: { from: number; to: number }): number | undefined {
  if (doc.sliceString(selection.from, selection.to) !== name || detail.length < name.length) return undefined;
  const from = Math.max(range.from, selection.to - detail.length);
  const to = Math.min(range.to, selection.from + detail.length);
  const text = doc.sliceString(from, to);
  let result: number | undefined;
  for (let at = text.indexOf(detail); at >= 0; at = text.indexOf(detail, at + 1)) {
    const offset = selection.from - from - at;
    if (offset < 0 || detail.slice(offset, offset + name.length) !== name) continue;
    if (result !== undefined) return undefined;
    result = offset;
  }
  return result;
}

/** Normalize both standard response shapes. A flat SymbolInformation list
 * stays flat: a container's name alone cannot identify its declaration. */
export function documentSymbols(doc: Text, uri: string, value: unknown): DocumentSymbol[] {
  if (!Array.isArray(value)) return [];
  const visit = (items: unknown[], parent?: { from: number; to: number }): DocumentSymbol[] => {
    const result: DocumentSymbol[] = [];
    for (const raw of items) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as WireSymbol;
      if (typeof item.name !== "string" || !item.name.trim() ||
          typeof item.kind !== "number" || !Number.isSafeInteger(item.kind) || item.kind < 1) continue;
      const flat = item.location !== undefined;
      if (flat) {
        const path = typeof item.location?.uri === "string" ? pathFromUri(item.location.uri) : undefined;
        if (!path || uriFromPath(path) !== uri) continue;
      }
      const range = offsets(doc, flat ? item.location?.range : item.range);
      const selection = offsets(doc, flat ? item.location?.range : item.selectionRange);
      if (!range || !selection || selection.from < range.from || selection.to > range.to ||
          (parent && (range.from < parent.from || range.to > parent.to))) continue;
      const rawDetail = flat ? item.containerName : item.detail;
      const detail = typeof rawDetail === "string" ? rawDetail : undefined;
      const detailNameOffset = !flat && detail
        ? authoredNameOffset(doc, detail, item.name, range, selection) : undefined;
      result.push({
        name: item.name, detail, detailNameOffset, kind: item.kind,
        deprecated: item.deprecated === true || (Array.isArray(item.tags) && item.tags.includes(1)),
        ...range, selectionFrom: selection.from, selectionTo: selection.to,
        children: !flat && Array.isArray(item.children) ? visit(item.children, range) : [],
      });
    }
    return result;
  };
  return visit(value);
}

/** LSP's protocol-defined SymbolKind is not a language-specific token legend. */
const icons: Partial<Record<number, SymbolKind>> = {
  1: "file", 2: "module", 3: "module", 4: "module", 5: "class", 6: "method",
  7: "field", 8: "field", 9: "method", 10: "enum", 11: "interface", 12: "function",
  13: "field", 14: "const", 22: "variant", 23: "struct", 24: "field", 25: "function",
  26: "typeAlias",
};

export function documentSymbolIcon(kind: number): SymbolKind {
  return icons[kind] ?? "text";
}
