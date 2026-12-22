import { useEffect, useMemo, useRef, useState } from "react";
import type { EditorSelection, Text } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { getEditorView, useEditorView } from "../widgets/Editor/registry/editorRegistry";
import { Tree, type TreeNode } from "../widgets/Tree";
import { SymbolIcon } from "../widgets/SymbolIcon";
import { SearchField } from "../widgets/SearchField";
import { HighlightedText } from "../widgets/HighlightedText";
import { useT } from "../infra/i18n";
import { documentSymbolProvider } from "./languageIntelligence";
import { documentSymbolIcon, type DocumentSymbol, type DocumentSymbolProvider } from "./documentSymbols";
import "./documentSymbolOutline.css";

interface Snapshot {
  view: EditorView;
  doc: Text;
  provider: DocumentSymbolProvider;
  symbols?: readonly DocumentSymbol[];
  failed?: boolean;
}

function branchIds(nodes: TreeNode<DocumentSymbol>[]): string[] {
  return nodes.flatMap(node => node.children ? [node.id, ...branchIds(node.children)] : []);
}

/** Follow the innermost server-declared range visible in the tree. Collapsed
 * branches remain collapsed, and positions between declarations select none. */
function currentNode(nodes: TreeNode<DocumentSymbol>[], expanded: Set<string>, head: number): TreeNode<DocumentSymbol> | undefined {
  let best: TreeNode<DocumentSymbol> | undefined;
  for (const node of nodes) {
    const { from, to } = node.data;
    if (head < from || head >= to) continue;
    const candidate = node.children && expanded.has(node.id)
      ? currentNode(node.children, expanded, head) ?? node : node;
    if (!best || candidate.data.to - candidate.data.from < best.data.to - best.data.from) best = candidate;
  }
  return best;
}

function matchRanges(text: string, patterns: readonly RegExp[]): [number, number][] {
  return patterns.flatMap(pattern => [...text.matchAll(pattern)].map(match =>
    [match.index, match.index + match[0].length] as [number, number]));
}

function markedPart(text: string, ranges: readonly [number, number][], from = 0, to = text.length) {
  const part = text.slice(from, to);
  const local = ranges.filter(([start, end]) => start < to && end > from)
    .map(([start, end]) => [start - from, end - from] as const);
  return local.length ? <HighlightedText text={part} ranges={local} /> : part;
}

function symbolLabel(symbol: DocumentSymbol, patterns: readonly RegExp[] = []) {
  const offset = symbol.detailNameOffset;
  const detail = symbol.detail;
  const detailRanges = detail ? matchRanges(detail, patterns) : [];
  const nameText = detail && offset !== undefined
    ? markedPart(detail, detailRanges, offset, offset + symbol.name.length)
    : markedPart(symbol.name, matchRanges(symbol.name, patterns));
  const name = <span data-deprecated={symbol.deprecated || undefined}>{nameText}</span>;
  return <span className="sp-document-symbol-label" title={detail}>
    {detail && offset !== undefined
      ? <span className="sp-document-symbol-signature">
        <span className="sp-document-symbol-detail">{markedPart(detail, detailRanges, 0, offset)}</span>
        {name}
        <span className="sp-document-symbol-detail">{markedPart(detail, detailRanges, offset + symbol.name.length)}</span>
      </span>
      : <>{name}{detail && <span className="sp-document-symbol-detail">{markedPart(detail, detailRanges)}</span>}</>}
  </span>;
}

function treeNodes(symbols: readonly DocumentSymbol[], parent = ""): TreeNode<DocumentSymbol>[] {
  const occurrences = new Map<string, number>();
  return symbols.map(symbol => {
    const key = JSON.stringify([symbol.kind, symbol.name]);
    const occurrence = occurrences.get(key) ?? 0;
    occurrences.set(key, occurrence + 1);
    const id = parent + "/" + key + ":" + occurrence;
    return {
      id, text: symbol.name, data: symbol,
      label: symbolLabel(symbol),
      openable: true,
      ...(symbol.children.length ? { children: treeNodes(symbol.children, id) } : {}),
    };
  });
}

/** Filter the complete tree, retaining original IDs and ancestor context. */
function filterNodes(nodes: TreeNode<DocumentSymbol>[], query: string) {
  const matches: TreeNode<DocumentSymbol>[] = [];
  if (!query) return { nodes, matches };
  const patterns = query.split(/\s+/).map(term => new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu"));
  const visit = (items: TreeNode<DocumentSymbol>[]): TreeNode<DocumentSymbol>[] => items.flatMap(node => {
    const text = `${node.data.name} ${node.data.detail ?? ""}`;
    const match = patterns.every(pattern => text.search(pattern) >= 0);
    if (match) matches.push(node);
    const children = node.children ? visit(node.children) : [];
    return match || children.length
      ? [{ ...node, faded: !match, label: match ? symbolLabel(node.data, patterns) : node.label,
        children: children.length ? children : undefined }]
      : [];
  });
  return { nodes: visit(nodes), matches };
}

/** Dockable, language-neutral outline of the currently mounted text editor.
 * Requests are lazy, debounced and tied to the exact editor/document/provider. */
export function DocumentSymbolOutline({ path }: { path?: string | null }) {
  const t = useT();
  const view = useEditorView(path);
  const doc = view?.state.doc;
  const provider = view && documentSymbolProvider(view);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [expansion, setExpansion] = useState<{ view: EditorView; collapsed: Set<string> }>();
  const [searchExpansion, setSearchExpansion] = useState<{ view: EditorView; collapsed: Set<string> }>();
  const [search, setSearch] = useState("");
  const [manualSelection, setManualSelection] = useState<{ snapshot: Snapshot; selection: EditorSelection; ids: Set<string> }>();

  useEffect(() => {
    if (!view || !doc || !provider) return;
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && !!path && getEditorView(path) === view && view.state.doc === doc
      && documentSymbolProvider(view) === provider;
    const timer = setTimeout(async () => {
      if (!current()) return;
      try {
        const symbols = await provider(view, controller.signal);
        if (current()) setSnapshot({ view, doc, provider, symbols });
      } catch {
        if (current()) setSnapshot({ view, doc, provider, failed: true });
      }
    }, 160);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [path, view, doc, provider]);
  // Keep the last tree mounted during edits in the same editor and provider.
  // Its old ranges may be shown, but never used for navigation.
  const display = snapshot?.view === view && snapshot?.provider === provider ? snapshot : undefined;
  const result = display?.doc === doc ? display : undefined;
  const allNodes = useMemo(() => treeNodes(display?.symbols ?? []), [display]);
  const query = search.trim();
  const { nodes, matches } = useMemo(() => filterNodes(allNodes, query), [allNodes, query]);
  const refreshing = !!view && !!provider && !result && allNodes.length > 0;
  const branches = useMemo(() => branchIds(nodes), [nodes]);
  const branchState = query ? searchExpansion : expansion;
  const collapsed = branchState?.view === view ? branchState?.collapsed : undefined;
  const expanded = useMemo(() => new Set(branches.filter(id => !collapsed?.has(id))), [branches, collapsed]);
  const selection = view?.state.selection;
  const head = result ? selection?.main.head : undefined;
  const currentId = useMemo(() => head === undefined ? undefined : currentNode(nodes, expanded, head)?.id,
    [nodes, expanded, head]);
  // The tree is still independently navigable. A click or keyboard selection
  // lasts until the editor selection or its document-symbol snapshot changes.
  const manual = !!manualSelection && manualSelection.snapshot === result && manualSelection.selection === selection;
  const lastSelection = useRef<{ snapshot: Snapshot; ids: Set<string> } | undefined>(undefined);
  const selectedIds = useMemo(() => {
    if (refreshing && lastSelection.current && lastSelection.current.snapshot === display) return lastSelection.current.ids;
    return manual ? manualSelection.ids : new Set(currentId ? [currentId] : []);
  }, [refreshing, display, manual, manualSelection, currentId]);
  useEffect(() => {
    if (result) lastSelection.current = { snapshot: result, ids: selectedIds };
  }, [result, selectedIds]);
  const reveal = useMemo(() => !manual && currentId ? { id: currentId } : null,
    [manual, currentId, view]);
  const activate = (data: DocumentSymbol) => {
    if (!view || !path || getEditorView(path) !== view || !result || view.state.doc !== result.doc || documentSymbolProvider(view) !== result.provider) return;
    view.dispatch({ selection: { anchor: data.selectionFrom, head: data.selectionTo },
      effects: EditorView.scrollIntoView(data.selectionFrom, { y: "center" }) });
    view.focus();
  };
  const message = !view ? t("Open a text document to see its structure.")
    : !provider ? t("Document symbols are not supported.")
    : !result && !refreshing ? t("Loading…")
    : result?.failed ? t("The language server did not return document symbols.")
    : !display?.symbols ? t("Document symbols are not supported.")
    : !allNodes.length ? t("No document symbols.")
    : !nodes.length ? t("No matching document symbols.") : undefined;
  return <div className="sp-document-symbol-outline" aria-busy={refreshing || undefined}>
    {view && provider && <div className="sp-document-symbol-search">
      <SearchField value={search} clearable placeholder={t("Search document symbols")} aria-label={t("Search document symbols")}
        onValueChange={value => {
          setSearch(value);
          setSearchExpansion(undefined);
          setManualSelection(undefined);
        }}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing && query && result && matches[0]) {
            event.preventDefault();
            activate(matches[0].data);
          }
        }}
        trailing={query && display?.symbols ? <span className="sp-document-symbol-match-count" aria-live="polite">
          {t("Matches: {count}", { count: matches.length })}
        </span> : undefined} />
    </div>}
    {message ? <div className="sp-document-symbol-message" role="status">{message}</div>
      : <Tree key={path} nodes={nodes} expandedIds={expanded} selectedIds={selectedIds} reveal={reveal}
        onSelectionChange={ids => {
          if (result && selection) setManualSelection({ snapshot: result, selection, ids });
        }}
        onExpandedChange={ids => {
          if (view) {
            const update = { view, collapsed: new Set(branches.filter(id => !ids.has(id))) };
            if (query) setSearchExpansion(update);
            else setExpansion(update);
            setManualSelection(undefined);
          }
        }}
        renderIcon={node => <SymbolIcon kind={documentSymbolIcon(node.data.kind)} />}
        onActivate={({ data }) => activate(data)} />}
    {refreshing && <div className="sp-document-symbol-refreshing" role="status">{t("Loading…")}</div>}
  </div>;
}
