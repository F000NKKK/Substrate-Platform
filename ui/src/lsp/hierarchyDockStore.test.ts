import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearDockHierarchy, getDockHierarchy, openDockHierarchy, registerHierarchyDock, setHierarchyExpanded, setHierarchyDirection, type DockHierarchyRequest } from "./hierarchyDockStore";
import { prepareHierarchy, type HierarchyNode } from "./hierarchy";

const current = () => true;
const params = { textDocument: { uri: "file:///workspace/a.rs" }, position: { line: 1, character: 2 } };
async function root(name: string): Promise<HierarchyNode> {
  const selectionRange = { start: { line: 1, character: 1 }, end: { line: 1, character: 5 } };
  const [node] = (await prepareHierarchy(async () => [{ name, kind: 12, uri: params.textDocument.uri, range: selectionRange, selectionRange, data: name }], "callers", params, current))!;
  return node;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
function request(roots: readonly HierarchyNode[], partial: Partial<DockHierarchyRequest> = {}): DockHierarchyRequest {
  return { direction: "callers", current, prepare: async () => [...roots], expand: async () => [], ...partial };
}

let unregister: () => void;
beforeEach(() => { unregister = registerHierarchyDock(); });
afterEach(() => { clearDockHierarchy(); unregister(); });

describe("hierarchy dock lifecycle", () => {
  it("keeps independent roots and ignores late replies from a superseded request", async () => {
    const old = deferred<HierarchyNode[]>(), first = await root("first"), second = await root("second");
    openDockHierarchy(request([], { prepare: () => old.promise }));
    openDockHierarchy(request([first, second]));
    await vi.waitFor(() => expect(getDockHierarchy().roots).toEqual([first, second]));
    old.resolve([await root("old")]);
    await old.promise;
    await Promise.resolve();
    expect(getDockHierarchy().roots).toEqual([first, second]);
  });

  it("queries only expanded non-cycle nodes, coalesces one in-flight request", async () => {
    const first = await root("first"), second = await root("second"), cycle = { ...await root("loop"), cycle: true };
    const response = deferred<HierarchyNode[]>(), expand = vi.fn(() => response.promise);
    openDockHierarchy(request([first, second, cycle], { expand }));
    await vi.waitFor(() => expect(getDockHierarchy().roots).toHaveLength(3));
    expect(expand).not.toHaveBeenCalled();
    setHierarchyExpanded(new Set([first.id, cycle.id]));
    expect(expand).toHaveBeenCalledTimes(1);
    setHierarchyExpanded(new Set());
    setHierarchyExpanded(new Set([first.id]));
    expect(expand).toHaveBeenCalledTimes(1);
    response.resolve([]);
    await vi.waitFor(() => expect(getDockHierarchy().branches.get(first.id)?.children).toEqual([]));
    setHierarchyExpanded(new Set());
    setHierarchyExpanded(new Set([first.id]));
    expect(expand).toHaveBeenCalledTimes(1);
    expect(getDockHierarchy().branches.has(second.id)).toBe(false);
  });

  it("rejects stale relation replies and won't expand another branch", async () => {
    let live = true;
    const first = await root("first"), second = await root("second"), response = deferred<HierarchyNode[]>();
    const expand = vi.fn(() => response.promise);
    openDockHierarchy(request([first, second], { current: () => live, expand }));
    await vi.waitFor(() => expect(getDockHierarchy().roots).toHaveLength(2));
    setHierarchyExpanded(new Set([first.id]));
    live = false;
    response.resolve([second]);
    await vi.waitFor(() => expect(getDockHierarchy().branches.get(first.id)?.pending).toBe(false));
    expect(getDockHierarchy().branches.get(first.id)?.children).toBeUndefined();
    expect(getDockHierarchy().branches.get(first.id)?.error).toBeTruthy();
    setHierarchyExpanded(new Set([second.id]));
    expect(expand).toHaveBeenCalledTimes(1);
  });

  it("debounces edits, keeps the dock identity and refreshes expanded roots using only fresh handles", async () => {
    vi.useFakeTimers();
    try {
      const first = await root("first"), fresh = {...first, id: first.id + ":fresh", item: {...first.item, wire: {...first.item.wire, data: "new-server-handle"}}};
      let notify = () => {}, live = true;
      const oldExpand = vi.fn(async () => []), newExpand = vi.fn(async () => []);
      const refresh = vi.fn(() => request([fresh], {expand: newExpand}));
      const detach = vi.fn();
      openDockHierarchy(request([first], {current: () => live, expand: oldExpand, refresh, subscribeRefresh: callback => {notify = callback; return detach;}}));
      await vi.advanceTimersByTimeAsync(0);
      const id = getDockHierarchy().id;
      setHierarchyExpanded(new Set([first.id]));
      await vi.advanceTimersByTimeAsync(0);
      expect(oldExpand).toHaveBeenCalledTimes(1);
      live = false; notify();
      await vi.advanceTimersByTimeAsync(200); notify();
      await vi.advanceTimersByTimeAsync(379);
      expect(refresh).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(getDockHierarchy().id).toBe(id);
      expect(getDockHierarchy().roots).toEqual([fresh]);
      expect(getDockHierarchy().expanded.has(fresh.id)).toBe(true);
      expect(newExpand).toHaveBeenCalledWith(fresh, expect.any(Function), "callers");
      clearDockHierarchy(); expect(detach).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });
  it("automatically loads one root, switches directions without repreparing, and drops late results", async () => {
    const first = await root("first"), incoming = await root("incoming"), outgoing = await root("outgoing");
    const late = deferred<HierarchyNode[]>(), prepare = vi.fn(async () => [first]);
    const expand = vi.fn((_node, _current, direction) => direction === "callers" ? late.promise : Promise.resolve([outgoing]));
    openDockHierarchy(request([first], {prepare, expand}));
    await vi.waitFor(() => expect(expand).toHaveBeenCalledTimes(1));
    expect(getDockHierarchy().expanded.has(first.id)).toBe(true);
    setHierarchyDirection("subtypes"); // incompatible with call items
    expect(getDockHierarchy().direction).toBe("callers");
    setHierarchyDirection("callees");
    await vi.waitFor(() => expect(getDockHierarchy().branches.get(first.id)?.children).toEqual([outgoing]));
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(expand).toHaveBeenCalledWith(first, expect.any(Function), "callees");
    late.resolve([incoming]); await late.promise; await Promise.resolve();
    expect(getDockHierarchy().branches.get(first.id)?.children).toEqual([outgoing]);
  });
  it("never publishes stale refresh replies and does not reopen a cleared pane", async () => {
    vi.useFakeTimers();
    try {
      let notify = () => {}, oldLive = true, firstLive = true;
      const initial = await root("initial"), latest = await root("latest"), late = deferred<HierarchyNode[]>();
      let count = 0;
      const refresh = vi.fn(() => ++count === 1 ? request([], {current: () => firstLive, prepare: () => late.promise}) : request([latest]));
      const detach = vi.fn();
      openDockHierarchy(request([initial], {current: () => oldLive, refresh, subscribeRefresh: callback => {notify = callback; return detach;}}));
      await vi.advanceTimersByTimeAsync(0);
      oldLive = false; notify(); await vi.advanceTimersByTimeAsync(380);
      firstLive = false; notify(); await vi.advanceTimersByTimeAsync(380);
      expect(getDockHierarchy().roots).toEqual([latest]);
      late.resolve([initial]); await vi.advanceTimersByTimeAsync(0);
      expect(getDockHierarchy().roots).toEqual([latest]);
      notify(); clearDockHierarchy(); await vi.advanceTimersByTimeAsync(1000);
      expect(refresh).toHaveBeenCalledTimes(2);
      expect(getDockHierarchy().request).toBeNull();
      expect(detach).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });
});
