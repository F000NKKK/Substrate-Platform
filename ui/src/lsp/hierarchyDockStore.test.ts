import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearDockHierarchy, getDockHierarchy, openDockHierarchy, registerHierarchyDock, setHierarchyExpanded, type DockHierarchyRequest } from "./hierarchyDockStore";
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
});
