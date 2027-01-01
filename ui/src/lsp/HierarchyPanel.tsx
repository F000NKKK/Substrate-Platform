import { useEffect, useMemo } from "react";
import { useShell } from "../shell/ShellContext";
import { useT } from "../infra/i18n";
import { openFile } from "../documents/fileOpenBus";
import { getEditorView, useEditorView } from "../widgets/Editor/registry/editorRegistry";
import { Tree, type TreeNode } from "../widgets/Tree";
import { SymbolIcon } from "../widgets/SymbolIcon";
import { Toolbar, ToolbarButton, ToolbarLabel } from "../widgets/Toolbar";
import { Spacer } from "../widgets/Layout/Layout";
import { reportError } from "../output/reportError";
import { exactPositionOffset } from "./convert";
import { documentSymbolIcon } from "./documentSymbols";
import { hierarchyDirections, hierarchyLocation, hierarchySiteLocation, type HierarchyDirection, type HierarchyNode, type HierarchySite } from "./hierarchy";
import { HIERARCHY_PANEL, clearDockHierarchy, getDockHierarchy, registerHierarchyDock, setHierarchyExpanded, setHierarchyDirection, useDockHierarchy, type HierarchyBranch } from "./hierarchyDockStore";
import "./hierarchyPanel.css";

type Row = { node: HierarchyNode } | { site: HierarchySite };
type Translate = ReturnType<typeof useT>;

function directionLabel(direction: HierarchyDirection, t: Translate): string {
  switch (direction) {
    case "callers": return t("Incoming Calls");
    case "callees": return t("Outgoing Calls");
    case "supertypes": return t("Supertypes");
    case "subtypes": return t("Subtypes");
  }
}
function siteRow(parent: HierarchyNode, site: HierarchySite, index: number, t: Translate): TreeNode<Row> {
  const location = hierarchySiteLocation(site);
  const file = location.path.split(/[/\\]/).pop() || location.path;
  const label = file + ":" + location.line + ":" + location.column;
  return { id: parent.id + "/site:" + index, text: label, data: { site },
    label: <span className="sp-hierarchy-site" title={location.path}>{t("Call site")} · {label}</span> };
}
function treeNodes(nodes: readonly HierarchyNode[], branches: ReadonlyMap<string, HierarchyBranch>, t: Translate): TreeNode<Row>[] {
  return nodes.map(node => {
    const branch = branches.get(node.id), { item } = node;
    const children = [...node.sites.map((site, i) => siteRow(node, site, i, t)),
      ...treeNodes(branch?.children ?? [], branches, t)];
    // Unknown children are not a leaf until the server confirms emptiness.
    const expandable = children.length > 0 || (!node.cycle && branch?.children === undefined);
    const status = node.cycle ? t("Recursive") : branch?.pending ? t("Loading…")
      : branch?.error ? t("Hierarchy query failed.") : undefined;
    return {
      id: node.id, text: item.name, data: { node }, openable: true,
      label: <span className="sp-hierarchy-label" title={[item.detail, item.path].filter(Boolean).join("\n")}>
        <span data-deprecated={item.deprecated || undefined}>{item.name}</span>
        {item.detail && <span className="sp-hierarchy-detail">{item.detail}</span>}
      </span>,
      trailing: status && <span className="sp-hierarchy-status" title={branch?.error}>{status}</span>,
      ...(expandable ? { children } : {}),
    };
  });
}

/** A normal shell panel, opened for a new hierarchy request just like Rename. */
export function HierarchyHost() {
  const shell = useShell(), hierarchy = useDockHierarchy();
  const available = shell.toolWindows.some(window => window.id === HIERARCHY_PANEL);
  useEffect(() => available ? registerHierarchyDock() : undefined, [available]);
  useEffect(() => {
    if (available && hierarchy.request) shell.showToolWindow(HIERARCHY_PANEL);
    // Do not reopen a panel the user explicitly hid on each expansion.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hierarchy.id, available]);
  return null;
}

export function HierarchyPanel() {
  const t = useT(), hierarchy = useDockHierarchy();
  // Any editor revision, registration or reconfiguration can invalidate the
  // source snapshot. Subscribe even if no specific editor is selected here.
  useEditorView(null);
  const request = hierarchy.request, stale = !!request && !request.current();
  const nodes = useMemo(() => treeNodes(hierarchy.roots, hierarchy.branches, t), [hierarchy.roots, hierarchy.branches, t]);
  const activate = (row: Row) => {
    if (hierarchy.pending || !request?.current() || getDockHierarchy().id !== hierarchy.id || getDockHierarchy().request !== request || getDockHierarchy().relationRevision !== hierarchy.relationRevision) return;
    const location = "node" in row ? hierarchyLocation(row.node) : hierarchySiteLocation(row.site);
    const range = "node" in row ? row.node.item.selectionRange : row.site.range;
    const editor = getEditorView(location.path);
    // When the target is open, reject impossible UTF-16 boundaries rather
    // than letting a host clamp them to an unrelated identifier.
    if (editor && (exactPositionOffset(editor.state.doc, range.start) === undefined ||
      exactPositionOffset(editor.state.doc, range.end) === undefined)) {
      reportError(t("Hierarchy location is no longer valid.")); return;
    }
    openFile(location);
  };
  const message = !request ? t("Choose a symbol to view its hierarchy.")
    : hierarchy.pending ? (nodes.length ? undefined : t("Loading…"))
    : hierarchy.error || (stale ? t("Source changed; reopen the hierarchy.") : !nodes.length ? t("No hierarchy items.") : undefined);
  return <section className="sp-hierarchy-panel" aria-busy={hierarchy.pending}>
    <Toolbar>
      <ToolbarLabel>{request && hierarchy.direction ? directionLabel(hierarchy.direction, t) : t("Hierarchy")}</ToolbarLabel>
      <Spacer />
      {hierarchy.direction && hierarchyDirections(hierarchy.direction).map(direction => <ToolbarButton key={direction}
        icon={{ callers: "arrowLeft", callees: "arrowRight", supertypes: "arrowUp", subtypes: "arrowDown" }[direction]}
        label={directionLabel(direction, t)} active={hierarchy.direction === direction}
        disabled={hierarchy.pending || stale} onClick={() => setHierarchyDirection(direction)} />)}
      {hierarchy.pending && nodes.length > 0 && <ToolbarLabel>{t("Loading…")}</ToolbarLabel>}
      <ToolbarButton icon="trash" label="Clear All" disabled={!request} onClick={clearDockHierarchy} />
    </Toolbar>
    {message ? <div className="sp-hierarchy-message" role="status">{message}</div>
      : <div className="sp-hierarchy-tree"><Tree key={hierarchy.id} nodes={nodes} expandedIds={hierarchy.expanded}
          onExpandedChange={setHierarchyExpanded}
          onExpandAll={row => setHierarchyExpanded(new Set([...hierarchy.expanded, row.id]))}
          onActivate={row => activate(row.data)}
          renderIcon={row => <SymbolIcon kind={"node" in row.data ? documentSymbolIcon(row.data.node.item.kind) : "file"} />}
        /></div>}
  </section>;
}
