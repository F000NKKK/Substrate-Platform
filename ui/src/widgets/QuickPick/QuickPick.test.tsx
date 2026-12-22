import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, describe, expect, it } from "vitest";
import { QuickPick, type QuickPickItem } from "./QuickPick";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

describe("QuickPick incremental results", () => {
  it("keeps the selected identity when slower results arrive and resets for a new query", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const accepted: string[] = [];
    const items = (keys: string[]): QuickPickItem[] => keys.map(key => ({ key, label: key }));
    const render = async (keys: string[], query = "read", activeFilter = "all") => {
      await act(async () => root.render(<QuickPick embedded query={query} activeFilter={activeFilter}
        onQueryChange={() => {}} onAccept={item => accepted.push(item.key)} items={items(keys)} />));
    };
    const selected = () => host.querySelector('[role="option"][aria-selected="true"]')?.textContent;
    async function key(key: string) {
      await act(async () => { host.querySelector("input")!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); });
    }
    try {
      await render(["a", "b"]);
      expect(selected()).toBe("a");
      await key("ArrowDown");
      expect(selected()).toBe("b");
      await render(["new", "a", "b"]);
      expect(selected()).toBe("b");
      await key("Enter");
      expect(accepted).toEqual(["b"]);
      await render(["new", "a", "b"], "other");
      expect(selected()).toBe("new");
      await key("ArrowDown");
      expect(selected()).toBe("a");
      await render(["new", "a", "b"], "other", "types");
      expect(selected()).toBe("new");
      await key("ArrowDown");
      await render(["new", "b"], "other", "types");
      expect(selected()).toBe("new");
    } finally { await act(async () => root.unmount()); host.remove(); }
  });

  it("without explicit navigation follows the best first result", async () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    const render = async (keys: string[]) => {
      await act(async () => root.render(<QuickPick embedded query="read" onQueryChange={() => {}} onAccept={() => {}}
        items={keys.map(key => ({ key, label: key }))} />));
    };
    try {
      await render(["a"]);
      await render(["better", "a"]);
      expect(host.querySelector('[role="option"][aria-selected="true"]')?.textContent).toBe("better");
    } finally { await act(async () => root.unmount()); }
  });
});
