import { describe, expect, it, vi } from "vitest";
import { isWorkspaceType, searchWorkspaceSymbols, workspaceSymbolHits, type WorkspaceSymbolSession } from "./workspaceSymbols";

const location = (uri: string, line = 2, character = 3) => ({
  uri, range: { start: { line, character }, end: { line, character: character + 4 } },
});
const symbol = (uri = "file:///work/src/a.ys", name = "Reader", kind = 5) => ({ name, kind, containerName: "Demo", location: location(uri) });

describe("shared workspace symbol search", () => {
  it("preserves exact locations, decoded paths, standard kinds and deprecation", () => {
    const hits = workspaceSymbolHits("/work", "script", [
      { ...symbol("file:///work/src/%E4%B8%AD%20%23.ys"), tags: [1] },
      symbol("file:///work/src/a.ys", "Read", 6),
    ]);
    expect(hits).toEqual([
      { name: "Reader", kind: 5, container: "Demo", deprecated: true, path: "/work/src/中 #.ys", relativePath: "src/中 #.ys", line: 3, column: 4, language: "script" },
      { name: "Read", kind: 6, container: "Demo", deprecated: false, path: "/work/src/a.ys", relativePath: "src/a.ys", line: 3, column: 4, language: "script" },
    ]);
    expect(isWorkspaceType(5)).toBe(true);
    expect(isWorkspaceType(6)).toBe(false);
  });

  it("rejects malformed, URI-only, external and traversing results", () => {
    expect(workspaceSymbolHits("/work", "script", [
      null, symbol("https://example.com/a"), symbol("file:///work-other/a"),
      symbol("file:///work/%2e%2e/private.ys"),
      { ...symbol(), location: { uri: "file:///work/src/a.ys" } },
      { ...symbol(), location: location("file:///work/src/a.ys", -1, 0) },
      { ...symbol(), kind: "5" }, { ...symbol(), name: "" },
    ])).toEqual([]);
  });

  it("handles Windows case without treating a sibling folder as part of the project", () => {
    expect(workspaceSymbolHits("C:\\Work", "rust", [
      symbol("file:///c:/WORK/src/Reader.rs"), symbol("file:///c:/work-other/src/Reader.rs"),
    ])).toMatchObject([{ path: "c:\\WORK\\src\\Reader.rs", relativePath: "src/Reader.rs" }]);
  });

  it("queries opted-in active sessions only, preserving results through a failed server", async () => {
    const session = (language: string, provider: unknown, root = "/work") => ({
      root, language, start: vi.fn(async () => ({ workspaceSymbolProvider: provider })),
      request: vi.fn(async () => [symbol()]) as unknown as WorkspaceSymbolSession["request"],
    });
    const first = session("script", true);
    const second = session("rust", { resolveProvider: false });
    const disabled = session("xml", false);
    const other = session("script", true, "/other");
    const broken = session("yaml", true);
    broken.start = vi.fn(async () => { throw new Error("offline"); });
    const result = await searchWorkspaceSymbols("/work", "Read", [first, second, disabled, other, broken], new AbortController().signal);
    expect(result).toMatchObject({ providers: 2, failed: 1, hits: [{ name: "Reader", language: "script" }] });
    expect(first.request).toHaveBeenCalledWith("workspace/symbol", { query: "Read" });
    expect(second.request).toHaveBeenCalledTimes(1);
    expect(disabled.request).not.toHaveBeenCalled();
    expect(other.start).not.toHaveBeenCalled();
  });

  it("discards a superseded query even if the server replies afterwards", async () => {
    const controller = new AbortController();
    let reply!: (value: unknown) => void;
    const request = vi.fn(() => new Promise<unknown>(resolve => { reply = resolve; }));
    const session = {
      root: "/work", language: "rust", start: async () => ({ workspaceSymbolProvider: true }),
      request: request as unknown as WorkspaceSymbolSession["request"],
    };
    const pending = searchWorkspaceSymbols("/work", "reader", [session], controller.signal);
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    controller.abort();
    reply([symbol()]);
    expect(await pending).toBeUndefined();
  });

  it("does not dispatch superseded queued searches while a slow server is busy", async () => {
    let finish!: (value: unknown) => void;
    const request = vi.fn()
      .mockImplementationOnce(() => new Promise<unknown>(resolve => { finish = resolve; }))
      .mockResolvedValue([symbol()]);
    const session = {
      root: "/work", language: "rust", start: vi.fn(async () => ({ workspaceSymbolProvider: true })),
      request: request as unknown as WorkspaceSymbolSession["request"],
    };
    const first = new AbortController();
    const middle = new AbortController();
    const newest = new AbortController();
    const a = searchWorkspaceSymbols("/work", "r", [session], first.signal);
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    first.abort();
    const b = searchWorkspaceSymbols("/work", "re", [session], middle.signal);
    middle.abort();
    const c = searchWorkspaceSymbols("/work", "read", [session, session], newest.signal);
    expect(request).toHaveBeenCalledTimes(1);
    finish([symbol()]);
    expect(await a).toBeUndefined();
    expect(await b).toBeUndefined();
    expect(await c).toMatchObject({ providers: 1, failed: 0, hits: [{ name: "Reader" }] });
    expect(request.mock.calls).toEqual([["workspace/symbol", { query: "r" }], ["workspace/symbol", { query: "read" }]]);
  });

  it("throttles failed startup, but not a failed request or a replacement session", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(100);
    try {
      const start = vi.fn().mockRejectedValueOnce(new Error("not installed")).mockResolvedValue({ workspaceSymbolProvider: true });
      const request = vi.fn().mockRejectedValueOnce(new Error("busy")).mockResolvedValue([symbol()]);
      const session = { root: "/work", language: "rust", start, request: request as unknown as WorkspaceSymbolSession["request"] };
      const search = (target = session) => searchWorkspaceSymbols("/work", "read", [target], new AbortController().signal);
      expect(await search()).toMatchObject({ failed: 1 });
      expect(await search()).toMatchObject({ failed: 1 });
      expect(start).toHaveBeenCalledTimes(1);
      const replacement = { ...session, start: vi.fn().mockResolvedValue({ workspaceSymbolProvider: true }) };
      expect(await search(replacement)).toMatchObject({ failed: 1 });
      expect(await search(replacement)).toMatchObject({ providers: 1, failed: 0 });
      expect(replacement.start).toHaveBeenCalledTimes(2);
      clock.mockReturnValue(5100);
      expect(await search()).toMatchObject({ providers: 1, failed: 0 });
      expect(start).toHaveBeenCalledTimes(2);
    } finally { clock.mockRestore(); }
  });

  it("publishes the fast provider before another server finishes, in stable provider order", async () => {
    let finish!: (value: unknown) => void;
    const slow = {
      root: "/work", language: "rust", start: async () => ({ workspaceSymbolProvider: true }),
      request: (() => new Promise<unknown>(resolve => { finish = resolve; })) as unknown as WorkspaceSymbolSession["request"],
    };
    const fast = {
      root: "/work", language: "script", start: async () => ({ workspaceSymbolProvider: true }),
      request: (async () => [symbol("file:///work/src/a.ys", "ScriptReader")]) as unknown as WorkspaceSymbolSession["request"],
    };
    const progress = vi.fn();
    const result = searchWorkspaceSymbols("/work", "Reader", [slow, fast], new AbortController().signal, progress);
    await vi.waitFor(() => expect(progress).toHaveBeenCalledTimes(1));
    expect(progress).toHaveBeenLastCalledWith(expect.objectContaining({ providers: 1, hits: [expect.objectContaining({ name: "ScriptReader" })] }));
    finish([symbol("file:///work/src/a.rs", "RustReader")]);
    expect((await result)?.hits.map(hit => hit.name)).toEqual(["RustReader", "ScriptReader"]);
    expect(progress).toHaveBeenCalledTimes(2);
  });

  it("stops publishing incremental results after cancellation", async () => {
    let finish!: (value: unknown) => void;
    const slow = {
      root: "/work", language: "rust", start: async () => ({ workspaceSymbolProvider: true }),
      request: (() => new Promise<unknown>(resolve => { finish = resolve; })) as unknown as WorkspaceSymbolSession["request"],
    };
    const progress = vi.fn();
    const controller = new AbortController();
    const result = searchWorkspaceSymbols("/work", "Reader", [slow], controller.signal, progress);
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    controller.abort();
    finish([symbol()]);
    expect(await result).toBeUndefined();
    expect(progress).not.toHaveBeenCalled();
  });
});
