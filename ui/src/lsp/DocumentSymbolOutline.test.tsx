import { act } from "react";
import { createRoot } from "react-dom/client";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import { DocumentSymbolOutline } from "./DocumentSymbolOutline";
import { lspExtension } from "./lspExtension";
import { LspSession } from "./lspSession";
import type { LspHost } from "./lspHost";
import { notifyEditorUpdate, registerEditorView } from "../widgets/Editor/registry/editorRegistry";
import { documentSymbolProvider } from "./languageIntelligence";

vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}), emit: vi.fn(async () => {}) }));
const range = (from: number, to: number) => ({ start: { line: 0, character: from }, end: { line: 0, character: to } });
const symbol = (name: string, from = 0) => ({ name, kind: 12, range: range(from, from + name.length), selectionRange: range(from, from + name.length) });
const settle = () => new Promise(resolve => setTimeout(resolve, 210));

it("queries the current unsaved buffer, rejects stale responses, activates exact selections and switches documents", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let resolveFirst!: (result: unknown) => void;
  let requestCount = 0;
  let firstSynced = "";
  const requests: unknown[] = [];
  const host: LspHost = {
    languages: async () => [], start: async () => ({ documentSymbolProvider: true }),
    request: async <T,>(_root: string, _language: string, method: string, params: unknown) => {
      if (method !== "textDocument/documentSymbol") return null as T;
      requests.push(params);
      if (++requestCount === 1) return await new Promise<unknown>(resolve => { resolveFirst = resolve; }) as T;
      return [symbol(requestCount === 2 ? firstSynced : "Second")] as T;
    },
    notify: async () => {}, didOpen: async () => {}, didClose: async () => {},
    didChange: async (_root, _language, _path, _version, text) => { firstSynced = text; },
    didSave: async () => {}, stop: async () => {}, onNotification: async () => () => {}, onOutput: async () => () => {},
  };
  const session = new LspSession(host, "/w", "generic");
  const parent = document.body.appendChild(document.createElement("div"));
  const mount = createRoot(parent);
  const a = "/w/a", b = "/w/b";
  const editor = (path: string, doc: string) => new EditorView({
    parent: document.body.appendChild(document.createElement("div")),
    state: EditorState.create({ doc, extensions: [lspExtension(session, path), EditorView.updateListener.of(u => {
      if (u.docChanged || u.selectionSet || u.transactions.some(t => t.reconfigured)) notifyEditorUpdate();
    })] }),
  });
  const first = editor(a, "Old"), second = editor(b, "Second");
  const unregisterFirst = registerEditorView(a, first), unregisterSecond = registerEditorView(b, second);
  try {
    await act(async () => mount.render(<DocumentSymbolOutline path={a} />));
    await act(async () => { await settle(); });
    expect(requestCount).toBe(1);
    await act(async () => first.dispatch({ changes: { from: 0, to: 3, insert: "Current" } }));
    await act(async () => { await settle(); });
    expect(firstSynced).toBe("Current");
    expect(parent.textContent).toContain("Current");
    await act(async () => { resolveFirst([symbol("Old")]); await Promise.resolve(); });
    expect(parent.textContent).not.toContain("Old");
    const row = parent.querySelector<HTMLElement>(".sp-tree-row")!;
    expect(row).toBeTruthy();
    await act(async () => row.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(first.state.selection.main.from).toBe(0);
    expect(first.state.selection.main.to).toBe(7);
    await act(async () => mount.render(<DocumentSymbolOutline path={b} />));
    expect(parent.textContent).not.toContain("Current");
    await act(async () => { await settle(); });
    expect(parent.textContent).toContain("Second");
    expect(requests).toEqual([a, a, b].map(path => ({ textDocument: { uri: "file://" + path } })));
  } finally {
    await act(async () => mount.unmount());
    unregisterFirst(); unregisterSecond();
    first.destroy(); second.destroy();
    await session.stop(); parent.remove();
  }
});

it("does not request document symbols from a server without the capability", async () => {
  const request = vi.fn(async () => null);
  const host: LspHost = {
    languages: async () => [], start: async () => ({}), request: async <T,>() => await request() as T, notify: async () => {},
    didOpen: async () => {}, didClose: async () => {}, didChange: async () => {}, didSave: async () => {},
    stop: async () => {}, onNotification: async () => () => {}, onOutput: async () => () => {},
  };
  const session = new LspSession(host, "/w", "none");
  const view = new EditorView({ state: EditorState.create({ doc: "abc", extensions: lspExtension(session, "/w/a") }) });
  try {
    expect(await documentSymbolProvider(view)?.(view, new AbortController().signal)).toBeUndefined();
    expect(request).not.toHaveBeenCalled();
  } finally { view.destroy(); await session.stop(); }
});

it("renders an authored signature once and activates the selected overload", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const first = "i32 Compute(i32 value)", second = "i32 Compute(i32 left, i32 right)";
  const source = first + "\n" + second;
  const wire = [first, second].map((detail, line) => ({
    name: "Compute", kind: 12, detail, tags: line === 1 ? [1] : [],
    range: { start: { line, character: 0 }, end: { line, character: detail.length } },
    selectionRange: { start: { line, character: 4 }, end: { line, character: 11 } },
  }));
  const host: LspHost = {
    languages: async () => [], start: async () => ({ documentSymbolProvider: true }),
    request: async <T,>(_root: string, _language: string, method: string) =>
      (method === "textDocument/documentSymbol" ? wire : null) as T,
    notify: async () => {}, didOpen: async () => {}, didClose: async () => {}, didChange: async () => {},
    didSave: async () => {}, stop: async () => {}, onNotification: async () => () => {}, onOutput: async () => () => {},
  };
  const path = "/w/signatures", session = new LspSession(host, "/w", "generic");
  const parent = document.body.appendChild(document.createElement("div")), mount = createRoot(parent);
  const editor = new EditorView({ state: EditorState.create({ doc: source, extensions: lspExtension(session, path) }) });
  const unregister = registerEditorView(path, editor);
  try {
    await act(async () => mount.render(<DocumentSymbolOutline path={path} />));
    await act(async () => { await settle(); });
    const rows = [...parent.querySelectorAll<HTMLElement>(".sp-tree-row")];
    const labels = rows.map(row => row.querySelector(".sp-document-symbol-label")!);
    expect(labels.map(label => label.textContent)).toEqual([first, second]);
    expect(labels.map(label => label.getAttribute("title"))).toEqual([first, second]);
    expect(labels[1].querySelector("[data-deprecated]")?.textContent).toBe("Compute");
    await act(async () => rows[1].dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(editor.state.selection.main.from).toBe(first.length + 1 + 4);
    expect(editor.state.selection.main.to).toBe(first.length + 1 + 11);
  } finally {
    await act(async () => mount.unmount());
    unregister(); editor.destroy(); await session.stop(); parent.remove();
  }
});

it("follows the innermost visible symbol without another request or stealing tree selection", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const source = "Outer { First {} Second {} }\n\nLast {}";
  const first = { name: "First", kind: 12, range: range(8, 16), selectionRange: range(8, 13) };
  const second = { name: "Second", kind: 12, range: range(17, 26), selectionRange: range(17, 23) };
  const last = { name: "Last", kind: 12,
    range: { start: { line: 2, character: 0 }, end: { line: 2, character: 7 } },
    selectionRange: { start: { line: 2, character: 0 }, end: { line: 2, character: 4 } } };
  const wire = [{ name: "Outer", kind: 12, range: range(0, 28), selectionRange: range(0, 5), children: [first, second] }, last];
  const request = vi.fn(async (_method: string) => wire);
  const host: LspHost = {
    languages: async () => [], start: async () => ({ documentSymbolProvider: true }),
    request: async <T,>(_root: string, _language: string, method: string) =>
      (method === "textDocument/documentSymbol" ? await request(method) : null) as T,
    notify: async () => {}, didOpen: async () => {}, didClose: async () => {}, didChange: async () => {},
    didSave: async () => {}, stop: async () => {}, onNotification: async () => () => {}, onOutput: async () => () => {},
  };
  const path = "/w/follow", session = new LspSession(host, "/w", "generic");
  const parent = document.body.appendChild(document.createElement("div")), mount = createRoot(parent);
  const editor = new EditorView({
    parent: document.body.appendChild(document.createElement("div")),
    state: EditorState.create({ doc: source, extensions: [lspExtension(session, path),
      EditorView.updateListener.of(u => { if (u.selectionSet || u.docChanged) notifyEditorUpdate(); })] }),
  });
  const unregister = registerEditorView(path, editor);
  const selected = () => [...parent.querySelectorAll(".sp-tree-row[data-selected]")].map(row => row.textContent);
  const move = async (head: number) => act(async () => editor.dispatch({ selection: { anchor: head } }));
  try {
    await act(async () => mount.render(<DocumentSymbolOutline path={path} />));
    await act(async () => { await settle(); });
    expect(selected()).toEqual(["Outer"]);
    await move(11);
    expect(selected()).toEqual(["First"]);
    await move(21);
    expect(selected()).toEqual(["Second"]);
    const rows = [...parent.querySelectorAll<HTMLElement>(".sp-tree-row")];
    await act(async () => rows[1].click());
    expect(selected()).toEqual(["First"]);
    expect(editor.state.selection.main.head).toBe(21);
    await move(22);
    expect(selected()).toEqual(["Second"]);
    await act(async () => (rows[0].querySelector(".sp-tree-chevron") as HTMLElement).click());
    expect(selected()).toEqual(["Outer"]);
    expect(rows[0].getAttribute("aria-expanded")).toBe("false");
    await move(29);
    expect(selected()).toEqual([]);
    await move(source.indexOf("Last") + 2);
    expect(selected()).toEqual(["Last"]);
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => mount.unmount());
    unregister(); const editorParent = editor.dom.parentElement; editor.destroy(); editorParent?.remove(); await session.stop(); parent.remove();
  }
});

it("retains a stale tree during edits but never activates stale ranges", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let resolveRefresh!: (items: unknown) => void;
  let requests = 0;
  const wire = {
    name: "Outer", kind: 12, range: range(0, 17), selectionRange: range(0, 5),
    children: [symbol("Inner", 8)],
  };
  const host: LspHost = {
    languages: async () => [], start: async () => ({ documentSymbolProvider: true }),
    request: async <T,>(_root: string, _language: string, method: string) => {
      if (method !== "textDocument/documentSymbol") return null as T;
      if (++requests === 1) return [wire] as T;
      return await new Promise<unknown>(resolve => { resolveRefresh = resolve; }) as T;
    },
    notify: async () => {}, didOpen: async () => {}, didClose: async () => {}, didChange: async () => {},
    didSave: async () => {}, stop: async () => {}, onNotification: async () => () => {}, onOutput: async () => () => {},
  };
  const path = "/w/refresh", session = new LspSession(host, "/w", "generic");
  const parent = document.body.appendChild(document.createElement("div")), mount = createRoot(parent);
  const editor = new EditorView({
    state: EditorState.create({ doc: "Outer { Inner }  ", extensions: [lspExtension(session, path),
      EditorView.updateListener.of(u => { if (u.selectionSet || u.docChanged) notifyEditorUpdate(); })] }),
  });
  const unregister = registerEditorView(path, editor);
  const selected = () => parent.querySelector(".sp-tree-row[data-selected]")?.textContent;
  try {
    await act(async () => mount.render(<DocumentSymbolOutline path={path} />));
    await act(async () => { await settle(); });
    await act(async () => editor.dispatch({ selection: { anchor: 10 } }));
    const outer = parent.querySelector<HTMLElement>(".sp-tree-row")!;
    await act(async () => (outer.querySelector(".sp-tree-chevron") as HTMLElement).click());
    expect(selected()).toBe("Outer");
    await act(async () => editor.dispatch({ changes: { from: 0, insert: "  " } }));
    expect(parent.querySelector(".sp-tree-row")).toBe(outer);
    expect(parent.querySelector(".sp-document-symbol-outline")?.getAttribute("aria-busy")).toBe("true");
    expect(selected()).toBe("Outer");
    expect(outer.getAttribute("aria-expanded")).toBe("false");
    const head = editor.state.selection.main.head;
    await act(async () => outer.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(editor.state.selection.main.head).toBe(head);
    await act(async () => { await settle(); });
    expect(requests).toBe(2);
    const fresh = { ...wire, range: range(2, 19), selectionRange: range(2, 7), children: [symbol("Inner", 10)] };
    await act(async () => { resolveRefresh([fresh]); await Promise.resolve(); });
    expect(parent.querySelector(".sp-document-symbol-outline")?.hasAttribute("aria-busy")).toBe(false);
    expect(parent.querySelector(".sp-tree-row")).toBe(outer);
    expect(outer.getAttribute("aria-expanded")).toBe("false");
    expect(selected()).toBe("Outer");
    await act(async () => outer.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(editor.state.selection.main.from).toBe(2);
    expect(editor.state.selection.main.to).toBe(7);
  } finally {
    await act(async () => mount.unmount());
    unregister(); editor.destroy(); await session.stop(); parent.remove();
  }
});

it("filters symbols and details locally, keeping ancestor identity and restoring collapsed branches", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const source = "Outer { First {} Second {} }";
  const wire = [{
    name: "Outer", kind: 12, range: range(0, 28), selectionRange: range(0, 5),
    children: [
      { name: "First", kind: 12, detail: "Read alpha", range: range(8, 16), selectionRange: range(8, 13) },
      { name: "Second", kind: 12, detail: "Read beta", range: range(17, 26), selectionRange: range(17, 23) },
    ],
  }];
  const request = vi.fn(async () => wire);
  const host: LspHost = {
    languages: async () => [], start: async () => ({ documentSymbolProvider: true }),
    request: async <T,>(_root: string, _language: string, method: string) =>
      (method === "textDocument/documentSymbol" ? await request() : null) as T,
    notify: async () => {}, didOpen: async () => {}, didClose: async () => {}, didChange: async () => {},
    didSave: async () => {}, stop: async () => {}, onNotification: async () => () => {}, onOutput: async () => () => {},
  };
  const path = "/w/search", session = new LspSession(host, "/w", "generic");
  const parent = document.body.appendChild(document.createElement("div")), mount = createRoot(parent);
  const editor = new EditorView({
    state: EditorState.create({ doc: source, extensions: [lspExtension(session, path),
      EditorView.updateListener.of(u => { if (u.selectionSet) notifyEditorUpdate(); })] }),
  });
  const unregister = registerEditorView(path, editor);
  const rows = () => [...parent.querySelectorAll<HTMLElement>(".sp-tree-row")];
  const fill = async (input: HTMLInputElement, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  try {
    await act(async () => mount.render(<DocumentSymbolOutline path={path} />));
    await act(async () => { await settle(); });
    const [outer, , second] = rows();
    const id = second.dataset.nodeId;
    await act(async () => (outer.querySelector(".sp-tree-chevron") as HTMLElement).click());
    const input = parent.querySelector<HTMLInputElement>(".sp-search-field-input")!;
    await fill(input, "READ BETA");
    expect(rows().map(row => row.textContent)).toEqual(["Outer", "SecondRead beta"]);
    expect(rows()[1].dataset.nodeId).toBe(id);
    expect(outer.getAttribute("aria-expanded")).toBe("true");
    expect(parent.querySelector(".sp-document-symbol-match-count")?.textContent).toBe("Matches: 1");
    expect([...rows()[1].querySelectorAll(".sp-hl-match")].map(mark => mark.textContent)).toEqual(["Read", "beta"]);
    await act(async () => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(editor.state.selection.main.from).toBe(17);
    expect(editor.state.selection.main.to).toBe(23);
    await fill(input, "missing");
    expect(rows()).toHaveLength(0);
    expect(parent.textContent).toContain("No matching document symbols.");
    await fill(input, "");
    expect(rows()).toHaveLength(3);
    expect(rows()[0].getAttribute("aria-expanded")).toBe("false");
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => mount.unmount());
    unregister(); editor.destroy(); await session.stop(); parent.remove();
  }
});
