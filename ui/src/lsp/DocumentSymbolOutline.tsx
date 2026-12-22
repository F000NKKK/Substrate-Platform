import { useEffect, useMemo, useRef, useState } from "react";
import type { EditorSelection, Text } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { getEditorView, useEditorView } from "../widgets/Editor/registry/editorRegistry";
import { Tree, type TreeNode } from "../widgets/Tree";
import { SymbolIcon } from "../widgets/SymbolIcon";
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

function symbolLabel(symbol: DocumentSymbol) {
  const name = <span data-deprecated={symbol.deprecated || undefined}>{symbol.name}</span>;
  const offset = symbol.detailNameOffset;
  return <span className="sp-document-symbol-label" title={symbol.detail}>
    {symbol.detail && offset !== undefined
      ? <span className="sp-document-symbol-signature">
        <span className="sp-document-symbol-detail">{symbol.detail.slice(0, offset)}</span>
        {name}
        <span className="sp-document-symbol-detail">{symbol.detail.slice(offset + symbol.name.length)}</span>
      </span>
      : <>{name}{symbol.detail && <span className="sp-document-symbol-detail">{symbol.detail}</span>}</>}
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

/** Dockable, language-neutral outline of the currently mounted text editor.
 * Requests are lazy, debounced and tied to the exact editor/document/provider. */
export function DocumentSymbolOutline({ path }: { path?: string | null }) {
  const t = useT();
  const view = useEditorView(path);
  const doc = view?.state.doc;
  const provider = view && documentSymbolProvider(view);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [expansion, setExpansion] = useState<{ view: EditorView; collapsed: Set<string> }>();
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
  const nodes = useMemo(() => treeNodes(display?.symbols ?? []), [display]);
  const refreshing = !!view && !!provider && !result && nodes.length > 0;
  const branches = useMemo(() => branchIds(nodes), [nodes]);
  const collapsed = expansion?.view === view ? expansion?.collapsed : undefined;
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
  const message = !view ? t("Open a text document to see its structure.")
    : !provider ? t("Document symbols are not supported.")
    : refreshing ? undefined
    : !result ? t("Loading…")
    : result.failed ? t("The language server did not return document symbols.")
    : !result.symbols ? t("Document symbols are not supported.")
    : !nodes.length ? t("No document symbols.") : undefined;
  return <div className="sp-document-symbol-outline" aria-busy={refreshing || undefined}>
    {message ? <div className="sp-document-symbol-message" role="status">{message}</div>
      : <Tree key={path} nodes={nodes} expandedIds={expanded} selectedIds={selectedIds} reveal={reveal}
        onSelectionChange={ids => {
          if (result && selection) setManualSelection({ snapshot: result, selection, ids });
        }}
        onExpandedChange={ids => {
          if (view) {
            setExpansion({ view, collapsed: new Set(branches.filter(id => !ids.has(id))) });
            setManualSelection(undefined);
          }
        }}
        renderIcon={node => <SymbolIcon kind={documentSymbolIcon(node.data.kind)} />}
        onActivate={({ data }) => {
          if (!view || !path || getEditorView(path) !== view || !result || view.state.doc !== result.doc || documentSymbolProvider(view) !== result.provider) return;
          view.dispatch({ selection: { anchor: data.selectionFrom, head: data.selectionTo },
            effects: EditorView.scrollIntoView(data.selectionFrom, { y: "center" }) });
          view.focus();
        }} />}
    {refreshing && <div className="sp-document-symbol-refreshing" role="status">{t("Loading…")}</div>}
  </div>;
}
