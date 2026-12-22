import { describe, expect, it, vi } from "vitest";
import { expandHierarchy, hierarchyLocation, hierarchySiteLocation, hierarchySupported, prepareHierarchy } from "./hierarchy";

const bounds = (line: number, start = 2, end = 5) => ({ start: { line, character: start }, end: { line, character: end } });
const entry = (name: string, uri = "file:///workspace/a.rs", line = 1, data: unknown = { key: name }) => ({
  name, kind: 12, uri, range: { start: { line, character: 0 }, end: { line: line + 3, character: 0 } },
  selectionRange: bounds(line), data,
});
const params = { textDocument: { uri: "file:///workspace/a.rs" }, position: { line: 1, character: 3 } };
const current = () => true;

describe("language-neutral hierarchy requests", () => {
  it("uses only the capabilities negotiated for each direction", () => {
    expect(hierarchySupported({ callHierarchyProvider: {} }, "callers")).toBe(true);
    expect(hierarchySupported({ callHierarchyProvider: true }, "callees")).toBe(true);
    expect(hierarchySupported({ callHierarchyProvider: true }, "subtypes")).toBe(false);
    expect(hierarchySupported({ typeHierarchyProvider: {} }, "supertypes")).toBe(true);
    expect(hierarchySupported({ typeHierarchyProvider: false }, "subtypes")).toBe(false);
    expect(hierarchySupported({ typeHierarchyProvider: "true" }, "subtypes")).toBe(false);
    expect(hierarchySupported(null, "callers")).toBe(false);
  });

  it("keeps distinct roots sharing a declaration and passes the exact opaque item back", async () => {
    const first = entry("method", params.textDocument.uri, 1, { z: 1, a: [null, true] });
    const equivalent = { ...first, data: { a: [null, true], z: 1 } };
    const second = { ...first, data: { z: 2 } };
    const request = vi.fn(async (_method: string, _params: unknown): Promise<unknown> => [])
      .mockResolvedValueOnce([first, equivalent, second]);
    const roots = (await prepareHierarchy(request, "callers", params, current))!;
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("textDocument/prepareCallHierarchy", params);
    expect(roots).toHaveLength(2);
    expect(roots[0].id).not.toBe(roots[1].id);
    expect(roots[0].item.sourceIdentity).toBe(roots[1].item.sourceIdentity);
    expect(roots[0].item.wire).toBe(first);
    expect(await expandHierarchy(request, "callers", roots[1], current)).toEqual([]);
    expect(request.mock.calls[1][0]).toBe("callHierarchy/incomingCalls");
    expect((request.mock.calls[1][1] as { item: unknown }).item).toBe(second);
    expect(hierarchyLocation(roots[0])).toEqual({ path: "/workspace/a.rs", line: 2, column: 3 });
  });

  it("keeps incoming call sites with the caller and outgoing sites with the original root", async () => {
    const caller = entry("caller", "file:///workspace/b.rs", 10);
    const callee = entry("callee", "file:///workspace/c.rs", 20);
    const request = vi.fn(async (_method: string, _params: unknown): Promise<unknown> => [])
      .mockResolvedValueOnce([entry("root")])
      .mockResolvedValueOnce([{ from: caller, fromRanges: [bounds(11), bounds(99)] }, { from: caller, fromRanges: [bounds(11), bounds(12)] }])
      .mockResolvedValueOnce([{ to: callee, fromRanges: [bounds(2), bounds(21)] }]);
    const [root] = (await prepareHierarchy(request, "callers", params, current))!;
    const [incoming] = (await expandHierarchy(request, "callers", root, current))!;
    expect(incoming.sites.map(hierarchySiteLocation)).toEqual([
      { path: "/workspace/b.rs", line: 12, column: 3 }, { path: "/workspace/b.rs", line: 13, column: 3 },
    ]);
    const [outgoing] = (await expandHierarchy(request, "callees", root, current))!;
    expect(request.mock.calls[2][0]).toBe("callHierarchy/outgoingCalls");
    expect(hierarchyLocation(outgoing)).toEqual({ path: "/workspace/c.rs", line: 21, column: 3 });
    expect(outgoing.sites.map(hierarchySiteLocation)).toEqual([{ path: "/workspace/a.rs", line: 3, column: 3 }]);
  });

  it.each(["supertypes", "subtypes"] as const)("requests %s without inventing calls", async direction => {
    const wire = { ...entry("Base"), kind: 5 };
    const request = vi.fn(async (_method: string, _params: unknown): Promise<unknown> => [])
      .mockResolvedValueOnce([wire]).mockResolvedValueOnce([{ ...entry("Other", params.textDocument.uri, 8), kind: 5 }]);
    const [root] = (await prepareHierarchy(request, direction, params, current))!;
    const [child] = (await expandHierarchy(request, direction, root, current))!;
    expect(request.mock.calls.map(([method]) => method)).toEqual(["textDocument/prepareTypeHierarchy", "typeHierarchy/" + direction]);
    expect(child.item.name).toBe("Other");
    expect(child.sites).toEqual([]);
  });

  it("rejects malformed or out-of-selection positions and non-file locations", async () => {
    const valid = entry("valid");
    const request = vi.fn(async () => [
      null, { ...valid, uri: "https://example.com/a.rs" }, { ...valid, uri: "file:///bad%00path" },
      { ...valid, selectionRange: bounds(99) }, { ...valid, selectionRange: bounds(1, 5, 1) },
      { ...valid, selectionRange: bounds(1, -1) }, { ...valid, range: bounds(1, 0, Number.MAX_SAFE_INTEGER) },
      { ...valid, selectionRange: { start: null, end: {} } }, valid,
    ]);
    const roots = (await prepareHierarchy(request, "callers", params, current))!;
    expect(roots).toHaveLength(1);
    expect(roots[0].item.wire).toBe(valid);
  });

  it("lazily detects cycles along one branch and keeps sibling identities separate", async () => {
    const a = entry("a"), b = entry("b", "file:///workspace/b.rs", 4), c = entry("c", "file:///workspace/c.rs", 8);
    const request = vi.fn(async (_method: string, _params: unknown): Promise<unknown> => [])
      .mockResolvedValueOnce([a, c])
      .mockResolvedValueOnce([{ to: b, fromRanges: [] }])
      .mockResolvedValueOnce([{ to: { ...a, data: { other: true } }, fromRanges: [] }])
      .mockResolvedValueOnce([{ to: b, fromRanges: [] }]);
    const [root, sibling] = (await prepareHierarchy(request, "callees", params, current))!;
    expect(request).toHaveBeenCalledTimes(1);
    const [child] = (await expandHierarchy(request, "callees", root, current))!;
    const [loop] = (await expandHierarchy(request, "callees", child, current))!;
    expect(loop.cycle).toBe(true);
    expect(await expandHierarchy(request, "callees", loop, current)).toEqual([]);
    expect(request).toHaveBeenCalledTimes(3);
    const [other] = (await expandHierarchy(request, "callees", sibling, current))!;
    expect(other.cycle).toBe(false);
    expect(other.id).not.toBe(child.id);
    expect(other.item.identity).toBe(child.item.identity);
  });

  it("suppresses late prepare and expansion replies, and avoids stale RPCs", async () => {
    let live = true;
    const request = vi.fn(async () => { live = false; return [entry("root")]; });
    expect(await prepareHierarchy(request, "callers", params, () => live)).toBeUndefined();
    expect(await prepareHierarchy(request, "callers", params, () => live)).toBeUndefined();
    expect(request).toHaveBeenCalledTimes(1);
    const [root] = (await prepareHierarchy(async () => [entry("root")], "callers", params, current))!;
    live = true;
    expect(await expandHierarchy(request, "callers", root, () => live)).toBeUndefined();
    expect(await expandHierarchy(request, "callers", root, () => live)).toBeUndefined();
    expect(request).toHaveBeenCalledTimes(2);
  });
});
