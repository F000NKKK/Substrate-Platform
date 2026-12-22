import { useSyncExternalStore } from "react";
import { errorText } from "../infra/i18n";
import { t } from "../infra/i18n/i18n";
import type { HierarchyDirection, HierarchyNode } from "./hierarchy";

export const HIERARCHY_PANEL = "hierarchy";
export interface DockHierarchyRequest {
  readonly direction: HierarchyDirection;
  current(): boolean;
  prepare(current: () => boolean): Promise<HierarchyNode[] | undefined>;
  expand(node: HierarchyNode, current: () => boolean): Promise<HierarchyNode[] | undefined>;
}
export interface HierarchyBranch {
  readonly pending: boolean;
  readonly children?: readonly HierarchyNode[];
  readonly error?: string;
}
interface DockHierarchyState {
  readonly id: number;
  readonly request: DockHierarchyRequest | null;
  readonly roots: readonly HierarchyNode[];
  readonly pending: boolean;
  readonly error?: string;
  readonly branches: ReadonlyMap<string, HierarchyBranch>;
  readonly expanded: Set<string>;
}
function empty(id = 0): DockHierarchyState {
  return { id, request: null, roots: [], pending: false, branches: new Map(), expanded: new Set() };
}
let state = empty(), sequence = 0, hosts = 0;
const listeners = new Set<() => void>();
function set(next: DockHierarchyState) { state = next; listeners.forEach(fn => fn()); }
export function getDockHierarchy() { return state; }
export function useDockHierarchy() {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener); }, getDockHierarchy);
}
export function hierarchyDockAvailable() { return hosts > 0; }
export function registerHierarchyDock(): () => void {
  hosts++;
  let active = true;
  return () => { if (active) { active = false; if (!--hosts) clearDockHierarchy(); } };
}
export function clearDockHierarchy() { set(empty(++sequence)); }
export function openDockHierarchy(request: DockHierarchyRequest): boolean {
  if (!hierarchyDockAvailable()) return false;
  const id = ++sequence;
  const same = () => state.id === id && state.request === request;
  const current = () => same() && request.current();
  set({ ...empty(id), request, pending: true });
  void (async () => {
    try {
      const roots = await request.prepare(current);
      if (!same()) return;
      if (!current() || !roots) throw new Error(t("Source changed; reopen the hierarchy."));
      set({ ...state, roots, pending: false });
    } catch (error) {
      if (same()) set({ ...state, pending: false, error: errorText(error) });
    }
  })();
  return true;
}
function nodeWithId(id: string): HierarchyNode | undefined {
  const root = state.roots.find(node => node.id === id);
  if (root) return root;
  for (const branch of state.branches.values()) {
    const child = branch.children?.find(node => node.id === id);
    if (child) return child;
  }
}
function setBranch(nodeId: string, value: HierarchyBranch) {
  const branches = new Map(state.branches);
  branches.set(nodeId, value);
  set({ ...state, branches });
}
async function expandNode(nodeId: string) {
  const { id, request } = state, node = nodeWithId(nodeId), branch = state.branches.get(nodeId);
  if (!request || !node || node.cycle || branch?.pending || branch?.children !== undefined) return;
  const same = () => state.id === id && state.request === request;
  const current = () => same() && request.current();
  if (!current()) return;
  setBranch(nodeId, { pending: true });
  try {
    const children = await request.expand(node, current);
    if (!same()) return;
    if (!current() || !children) throw new Error(t("Source changed; reopen the hierarchy."));
    setBranch(nodeId, { pending: false, children });
  } catch (error) {
    if (same()) setBranch(nodeId, { pending: false, error: errorText(error) });
  }
}
export function setHierarchyExpanded(ids: Set<string>) {
  if (!state.request?.current()) return;
  const added = [...ids].filter(id => !state.expanded.has(id));
  set({ ...state, expanded: new Set(ids) });
  for (const id of added) void expandNode(id);
}
