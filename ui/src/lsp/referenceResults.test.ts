import { describe, expect, it, vi } from "vitest";
import { referenceHits } from "./referenceResults";
import type { LspLocation } from "./convert";

const location = (uri: string, from=0, to=2): LspLocation => ({
  uri, range: {start:{line:0,character:from}, end:{line:0,character:to}},
});

describe("reference result presentation", () => {
  it("reads each file once, preserves UTF-16 coordinates and ignores duplicate or invalid locations", async () => {
    const read = vi.fn(async () => "💡Reader");
    const hits = await referenceHits([
      location("file:///w/a.ys",2,8),
      location("file:///w/a.ys",2,8),
      location("file:///w/a.ys",0,2),
      location("file:///w/b.ys",-1,3),
      location("https://example.com/a"),
    ], read);
    expect(read).toHaveBeenCalledTimes(1);
    expect(hits.map(h => [h.column,h.ranges])).toEqual([[3,[[2,8]]],[1,[[0,2]]]]);
  });

  it("does not start new disk previews after cancellation", async () => {
    const controller = new AbortController();
    const waiting: ((value: string) => void)[] = [];
    const read = vi.fn(() => new Promise<string>(resolve => waiting.push(resolve)));
    const task = referenceHits(Array.from({length:24},(_,i)=>location(`file:///w/${i}.ys`)), read, controller.signal);
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(8));
    controller.abort();
    waiting.forEach(resolve => resolve("Read"));
    await task;
    expect(read).toHaveBeenCalledTimes(8);
  });
});
