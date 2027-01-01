import { useSyncExternalStore } from "react";
import { errorText } from "../infra/i18n";
import { t } from "../infra/i18n/i18n";
import { hierarchyDirections, type HierarchyDirection, type HierarchyNode } from "./hierarchy";

export const HIERARCHY_PANEL = "hierarchy";
export interface DockHierarchyRequest {
  readonly direction: HierarchyDirection;
  current(): boolean;
  prepare(current: () => boolean): Promise<HierarchyNode[] | undefined>;
  expand(node: HierarchyNode, current: () => boolean, direction: HierarchyDirection): Promise<HierarchyNode[] | undefined>;
  subscribeRefresh?(notify: () => void): () => void;
  refresh?(): DockHierarchyRequest | undefined;
}
export interface HierarchyBranch {
  readonly pending: boolean;
  readonly children?: readonly HierarchyNode[];
  readonly error?: string;
}
interface DockHierarchyState {
  readonly id: number;
  readonly request: DockHierarchyRequest | null;
  readonly direction: HierarchyDirection | null;
  readonly relationRevision: number;
  readonly roots: readonly HierarchyNode[];
  readonly pending: boolean;
  readonly error?: string;
  readonly branches: ReadonlyMap<string, HierarchyBranch>;
  readonly expanded: Set<string>;
}
function empty(id = 0): DockHierarchyState {
  return { id, request: null, direction: null, relationRevision: 0, roots: [], pending: false, branches: new Map(), expanded: new Set() };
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
let unsubscribe: (() => void) | undefined;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
const REFRESH_DEBOUNCE_MS = 380;
function stopRefresh() {
  clearTimeout(refreshTimer); refreshTimer = undefined;
  unsubscribe?.(); unsubscribe = undefined;
}
export function clearDockHierarchy() { stopRefresh(); set(empty(++sequence)); }

function semanticKey(node: HierarchyNode): string {
  const { sourceIdentity, name, kind, detail } = node.item;
  return JSON.stringify([sourceIdentity, name, kind, detail]);
}
function restoredRoots(old: readonly HierarchyNode[], expanded: ReadonlySet<string>, fresh: readonly HierarchyNode[]): Set<string> {
  // Match only unique, unchanged source identities, never replay old server data.
  const keys = new Map<string, number>(), newKeys = new Map<string, number>();
  for (const root of old) { const key = semanticKey(root); keys.set(key, (keys.get(key) ?? 0) + 1); }
  for (const root of fresh) { const key = semanticKey(root); newKeys.set(key, (newKeys.get(key) ?? 0) + 1); }
  const wanted = new Set(old.filter(root => expanded.has(root.id)).map(semanticKey));
  return new Set(fresh.filter(root => {
    const key = semanticKey(root);
    return wanted.has(key) && keys.get(key) === 1 && newKeys.get(key) === 1 && !root.cycle;
  }).map(root => root.id));
}
function initialExpansion(roots: readonly HierarchyNode[]): Set<string> {
  const root = roots.length === 1 ? roots[0] : undefined;
  return new Set(root && !root.cycle ? [root.id] : []);
}
function prepare(id: number, request: DockHierarchyRequest, preserve: boolean) {
  const same = () => state.id === id && state.request === request;
  const current = () => same() && request.current();
  const { roots, expanded, branches, direction } = state;
  set({ ...empty(id), request, direction: preserve ? direction : request.direction, pending: true,
    ...(preserve ? { roots, expanded, branches } : {}) });
  void (async () => {
    try {
      const fresh = await request.prepare(current);
      if (!same()) return;
      if (!current() || !fresh) throw new Error(t("Source changed; reopen the hierarchy."));
      const restored = preserve ? restoredRoots(roots, expanded, fresh) : initialExpansion(fresh);
      set({ ...state, roots: fresh, expanded: restored, branches: new Map(), pending: false });
      for (const rootId of restored) void expandNode(rootId);
    } catch (error) {
      if (same() && refreshTimer === undefined) set({ ...state, pending: false, error: errorText(error) });
    }
  })();
}
export function openDockHierarchy(request: DockHierarchyRequest): boolean {
  if (!hierarchyDockAvailable()) return false;
  stopRefresh();
  const id = ++sequence;
  if (request.subscribeRefresh && request.refresh) {
    unsubscribe = request.subscribeRefresh(() => {
      if (state.id !== id) return;
      clearTimeout(refreshTimer);
      // Old nodes immediately become non-navigable through request.current().
      // Keep old root expansion intent until the next successful generation.
      set({ ...state, pending: true, error: undefined });
      refreshTimer = setTimeout(() => {
        refreshTimer = undefined;
        if (state.id !== id) return;
        const next = request.refresh?.();
        if (!next) {
          stopRefresh();
          set({ ...state, pending: false, error: t("Source changed; reopen the hierarchy.") });
          return;
        }
        prepare(id, next, true);
      }, REFRESH_DEBOUNCE_MS);
    });
  }
  prepare(id, request, false);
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
  const { id, request, direction, relationRevision } = state, node = nodeWithId(nodeId), branch = state.branches.get(nodeId);
  if (!request || !direction || !node || node.cycle || branch?.pending || branch?.children !== undefined) return;
  const same = () => state.id === id && state.request === request && state.relationRevision === relationRevision;
  const current = () => same() && request.current();
  if (!current()) return;
  setBranch(nodeId, { pending: true });
  try {
    const children = await request.expand(node, current, direction);
    if (!same()) return;
    if (!current() || !children) throw new Error(t("Source changed; reopen the hierarchy."));
    setBranch(nodeId, { pending: false, children });
  } catch (error) {
    if (same() && refreshTimer === undefined) setBranch(nodeId, { pending: false, error: errorText(error) });
  }
}
export function setHierarchyExpanded(ids: Set<string>) {
  if (state.pending || !state.request?.current()) return;
  const added = [...ids].filter(id => !state.expanded.has(id));
  set({ ...state, expanded: new Set(ids) });
  for (const id of added) void expandNode(id);
}

/** Navigate the opposite relation from the same semantic root. Stale
 * responses from the previous direction cannot attach to the new tree. */
export function setHierarchyDirection(direction: HierarchyDirection) {
  const request = state.request;
  if (!request || !state.direction || state.pending || !request.current()
      || state.direction === direction || !hierarchyDirections(state.direction).includes(direction)) return;
  const expanded = initialExpansion(state.roots);
  set({ ...state, direction, relationRevision: state.relationRevision + 1, branches: new Map(), expanded });
  for (const rootId of expanded) void expandNode(rootId);
}
