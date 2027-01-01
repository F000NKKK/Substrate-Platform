import { codeActionMenu } from "./codeActionMenu";
import { currentCompletions, insertBracket, selectedCompletion, startCompletion } from "@codemirror/autocomplete";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorState, StateEffect, Text } from "@codemirror/state";
import { foldable } from "@codemirror/language";
import { rust } from "@codemirror/lang-rust";
import { editorSetup } from "../widgets/Editor/code/editorSetup";
import { basicSetup } from "codemirror";
import { EditorView, ViewUpdate } from "@codemirror/view";

vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(), emit: vi.fn(() => Promise.resolve()) }));

import { getDiagnostics, clearDiagnostics } from "../infra/diagnostics";
import { events } from "../infra/host/host.generated";
import { clearOutputBuffer, getOutputBuffer } from "../widgets/OutputPanel/outputBuffer";
import { onOpenFileRequest, type FileOpenRequest } from "../documents/fileOpenBus";
import { localDefinitionOffset, markupText, toCompletions, toDiagnostics, toOffset, toOpenRequest, toPosition } from "./convert";
import { CHANGE_DEBOUNCE_MS, lspExtension } from "./lspExtension";
import { canCodeActions, showCodeActions, canFormat, formatLanguageDocument } from "./languageIntelligence";
import { applyDockRename, cancelDockRename, getDockRename, registerRenameDock } from "./renameDockStore";
import { languageFor, type LanguageInfo, type LspHost, type LspNotification } from "./lspHost";
import { lspSession } from "./lspSession";
import { pathFromUri, uriFromPath } from "./uri";

/** A host that records every call and answers requests from `answers`. */
function fakeHost(answers: Record<string, unknown> = {}) {
  const calls: string[] = [];
  let listener: ((n: LspNotification) => void) | undefined;
  const record = (name: string) =>
    vi.fn(async (...args: unknown[]) => {
      calls.push(`${name} ${args.filter((a) => typeof a !== "object").join(" ")}`);
    });
  const host: LspHost = {
    languages: async () => [],
    start: vi.fn(async () => ({ hoverProvider: true, definitionProvider:true, completionProvider:{} })),
    request: async <T,>(_root: string, _language: string, method: string) => {
      calls.push(`request ${method}`);
      return answers[method] as T;
    },
    notify: record("notify"),
    didOpen: record("didOpen"),
    didChange: record("didChange"),
    didSave: record("didSave"),
    didClose: record("didClose"),
    stop: record("stop"),
    onNotification: async (handler) => {
      listener = handler;
      return () => {};
    },
    onOutput: async () => () => {},
  };
  return { host, calls, notify: (n: LspNotification) => listener?.(n) };
}

function editor(host: LspHost, doc: string, shiftClick = false, syntax = false) {
  const session = lspSession(host, "/w", "rust");
  const parent = document.createElement("div");
  document.body.appendChild(parent);
  return new EditorView({ state: EditorState.create({ doc, extensions: [syntax ? [rust(), editorSetup] : [], lspExtension(session, "/w/src/main.rs", { shiftClick })] }), parent });
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.useRealTimers();
  clearDiagnostics(() => true);
});

describe("uri", () => {
  it("encodes what a path can't keep and round-trips", () => {
    const path = "/home/me/my project/ü#1.rs";
    expect(uriFromPath(path)).toBe("file:///home/me/my%20project/%C3%BC%231.rs");
    expect(pathFromUri(uriFromPath(path))).toBe(path);
  });

  it("turns a Windows drive into a Windows path", () => {
    expect(uriFromPath("C:\\Users\\me\\a.rs")).toBe("file:///C:/Users/me/a.rs");
    expect(pathFromUri("file:///C:/Users/me/a.rs")).toBe("C:\\Users\\me\\a.rs");
    expect(pathFromUri("https://example.com/a")).toBeUndefined();
    expect(pathFromUri("file:///bad%zz")).toBeUndefined();
  });
});

describe("convert", () => {
  const doc = Text.of(["fn main() {", "    let x = 1;", "}"]);

  it("maps positions to offsets and back, clamped", () => {
    expect(toOffset(doc, { line: 1, character: 8 })).toBe(20);
    expect(toPosition(doc, 20)).toEqual({ line: 1, character: 8 });
    expect(toOffset(doc, { line: 9, character: 99 })).toBe(doc.length);
  });

  it("makes Error List entries 1-based with an exclusive end", () => {
    const [d] = toDiagnostics(
      "/w/a.rs",
      [{ range: { start: { line: 1, character: 8 }, end: { line: 1, character: 9 } }, severity: 2, code: "unused", message: "unused x" }],
      "rust"
    );
    expect(d).toEqual({
      severity: "warning",
      message: "unused x",
      code: "unused",
      codeHref: undefined,
      file: "/w/a.rs",
      line: 2,
      column: 9,
      endLine: 2,
      endColumn: 10,
      tool: "rust",
      origin: "live",
    });
  });

  it("reads completion lists and items' edits", () => {
    const result = toCompletions(
      doc,
      {
        items: [
          { label: "println!", kind: 3, documentation: { kind: "markdown", value: "Prints." } },
          { label: "x", kind: 6, textEdit: { newText: "x", range: { start: { line: 1, character: 7 }, end: { line: 1, character: 8 } } } },
        ],
      },
      20, 20
    );
    expect(result.from).toBe(19);
    expect(result.options.map((o) => [o.label, o.type])).toEqual([["println!", "function"], ["x", "variable"]]);
    const [option] = result.options;
    if (typeof option.info !== "function") throw new Error("Missing documentation");
    expect((option.info(option) as HTMLElement).querySelector("p")?.textContent).toBe("Prints.");
    const view = new EditorView({ state: EditorState.create({ doc }) });
    try {
      const replacement = result.options[1];
      if (typeof replacement.apply !== "function") throw new Error("Missing replacement");
      replacement.apply(view, replacement, result.from, 20);
      expect(view.state.doc.toString()).toBe(doc.toString().slice(0, 19) + "x" + doc.toString().slice(20));
    } finally { view.destroy(); }
  });

  it("accepts only a single in-bounds local declaration position for hover colors", () => {
    const uri = "file:///workspace/main.rs";
    const range = { start: { line: 1, character: 8 }, end: { line: 1, character: 9 } };
    expect(localDefinitionOffset({ uri, range }, uri, doc)).toBe(20);
    const link = { targetUri: uri, targetRange: range, targetSelectionRange: { ...range, start: { line: 1, character: 7 } } };
    expect(localDefinitionOffset([link], uri, doc)).toBe(19);
    expect(localDefinitionOffset([link, link], uri, doc)).toBeUndefined();
    expect(localDefinitionOffset({ uri, range: { ...range, start: { line: 1, character: 100 } } }, uri, doc)).toBeUndefined();
    expect(localDefinitionOffset({ uri, range }, "file:///workspace/other.rs", doc)).toBeUndefined();
  });

  it("applies list-level edit ranges and preserves opaque resolve data", async () => {
    const view = new EditorView({ state: EditorState.create({ doc: "preOLD" }) });
    const pos = (character: number) => ({ line: 0, character });
    const range = (start: number, end: number) => ({ start: pos(start), end: pos(end) });
    const resolve = vi.fn(async (_item: import("./convert").LspCompletionItem) => null);
    try {
      const result = toCompletions(view.state.doc, {
        itemDefaults: {
          editRange: { insert: range(0, 3), replace: range(0, 6) },
          data: { session: "opaque", index: [1, 2] },
        },
        items: [
          { label: "Preview", textEditText: "inserted", detail: "details" },
          { label: "Override", data: null, textEdit: { range: range(0, 3), newText: "Own" } },
        ],
      }, 0, 3, resolve, () => view.state);
      const [inherited, explicit] = result.options;
      if (typeof inherited.info !== "function" || typeof explicit.info !== "function" || typeof inherited.apply !== "function")
        throw new Error("Missing completion");
      await inherited.info(inherited);
      await explicit.info(explicit);
      expect(resolve.mock.calls[0][0]).toMatchObject({
        data: { session: "opaque", index: [1, 2] },
        textEdit: { insert: range(0, 3), replace: range(0, 6), newText: "inserted" },
      });
      expect(resolve.mock.calls[1][0]).toMatchObject({
        data: null, textEdit: { range: range(0, 3), newText: "Own" },
      });
      inherited.apply(view, inherited, 0, 3);
      expect(view.state.doc.toString()).toBe("inserted");
    } finally { view.destroy(); }
  });

  it("uses the label for a shared plain range and rejects malformed defaults", () => {
    const view = new EditorView({ state: EditorState.create({ doc: "😀 old" }) });
    const pos = (character: number) => ({ line: 0, character });
    try {
      const result = toCompletions(view.state.doc, {
        itemDefaults: { editRange: { start: pos(3), end: pos(6) } },
        items: [{ label: "new", insertText: "not the shared edit" }],
      }, 3, 5);
      const option = result.options[0];
      if (typeof option.apply !== "function") throw new Error("Missing replacement");
      option.apply(view, option, 3, 5);
      expect(view.state.doc.toString()).toBe("😀 new");
      const rejected = toCompletions(view.state.doc, {
        itemDefaults: { editRange: { start: pos(1), end: pos(6) } },
        items: [{ label: "bad" }],
      }, 3, 5);
      expect(rejected.options).toEqual([]);
    } finally { view.destroy(); }
  });

  it("does not split a Unicode code point in completion or definition ranges", () => {
    const view = new EditorView({ state: EditorState.create({ doc: "😀 Item" }) });
    const pos = (character: number) => ({ line: 0, character });
    const range = (start: number, end: number) => ({ start: pos(start), end: pos(end) });
    try {
      const result = toCompletions(view.state.doc, [
        { label: "Broken", textEdit: { range: range(1, 7), newText: "Broken" } },
        { label: "Broken import", additionalTextEdits: [{ range: range(0, 1), newText: "" }] },
        { label: "Valid", textEdit: { range: range(3, 7), newText: "Valid" } },
      ], 3, 7);
      expect(result.options.map(option => option.label)).toEqual(["Valid"]);
      const option = result.options[0];
      if (typeof option.apply !== "function") throw new Error("Missing replacement");
      option.apply(view, option, result.from, 7);
      expect(view.state.doc.toString()).toBe("😀 Valid");
      const uri = "file:///workspace/file";
      expect(localDefinitionOffset({ uri, range: range(1, 2) }, uri, view.state.doc)).toBeUndefined();
      expect(localDefinitionOffset({ uri, range: range(2, 3) }, uri, view.state.doc)).toBe(2);
    } finally { view.destroy(); }
  });

  it("joins hover contents and finds a definition's target", () => {
    expect(markupText([{ language: "rust", value: "fn main()" }, "Entry point."])).toBe("```rust\nfn main()\n```\n\nEntry point.");
    const range = { start: { line: 4, character: 2 }, end: { line: 4, character: 6 } };
    expect(toOpenRequest([{ targetUri: "file:///w/lib.rs", targetRange: range }])).toEqual({ path: "/w/lib.rs", line: 5, column: 3 });
    expect(toOpenRequest(null)).toBeUndefined();
  });

  it("ignores malformed and non-file definition targets without losing a valid target", () => {
    const range = { start: { line: 4, character: 2 }, end: { line: 4, character: 6 } };
    expect(toOpenRequest([
      { uri: "file:///w/bad.rs", range: { ...range, start: { line: -1, character: 2 } } },
      { uri: "https://example.com/a", range },
      { uri: "file:///w/good.rs", range },
    ])).toEqual({ path: "/w/good.rs", line: 5, column: 3 });
    expect(toOpenRequest({ uri: "file:///w/bad.rs", range: { ...range, start: { line: 4, character: 9 } } })).toBeUndefined();
    expect(toOpenRequest({ uri: "file:///w/bad.rs" } as Parameters<typeof toOpenRequest>[0])).toBeUndefined();
  });
});

describe("languageFor", () => {
  const languages: LanguageInfo[] = [
    { id: "rust", extensions: ["rs"], fileNames: [], hasServer: true },
    { id: "toml", extensions: ["toml"], fileNames: ["Cargo.lock"], hasServer: false },
  ];

  it("picks by file name before extension", () => {
    expect(languageFor(languages, "/w/src/MAIN.RS")?.id).toBe("rust");
    expect(languageFor(languages, "C:\\w\\Cargo.lock")?.id).toBe("toml");
    expect(languageFor(languages, "/w/README")).toBeUndefined();
  });
});

it("waits for an in-flight start before stopping and reopening the same workspace", async () => {
  const { host } = fakeHost();
  let resolve!: (value: unknown) => void;
  vi.mocked(host.start).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  const first = lspSession(host, "/w", "rust");
  const started = first.start();
  await settle();
  const stopped = first.stop();
  const reopened = lspSession(host, "/w", "rust").start();
  expect(host.stop).not.toHaveBeenCalled();
  expect(host.start).toHaveBeenCalledTimes(1);
  resolve({});
  await Promise.all([started, stopped, reopened]);
  expect(host.stop).toHaveBeenCalledTimes(1);
  expect(host.start).toHaveBeenCalledTimes(2);
  expect(vi.mocked(host.stop).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(host.start).mock.invocationCallOrder[1]);
});

describe("lspExtension", () => {
  it("autoformats only a typed closing brace, even if the server advertises other characters",async()=>{
    const source="fn a() {\n    let x =1";
    const {host,calls}=fakeHost({"textDocument/onTypeFormatting":[{range:{start:{line:1,character:11},end:{line:1,character:11}},newText:" "}]});
    vi.mocked(host.start).mockResolvedValue({documentOnTypeFormattingProvider:{firstTriggerCharacter:"=",moreTriggerCharacter:[";", "\n", "}"]}});
    const view=editor(host,source,false,true);
    const type=(insert:string)=>{const from=view.state.doc.length;view.dispatch({changes:{from,insert},selection:{anchor:from+insert.length},userEvent:"input.type"});};
    try{
      await vi.waitFor(()=>expect(calls.some(c=>c.startsWith("didOpen"))).toBe(true));
      await settle();
      type(";"); await new Promise(resolve=>setTimeout(resolve,100));
      type("\n"); await new Promise(resolve=>setTimeout(resolve,100));
      expect(calls.filter(c=>c==="request textDocument/onTypeFormatting")).toHaveLength(0);
      type("}");
      await vi.waitFor(()=>expect(view.state.doc.toString()).toBe("fn a() {\n    let x = 1;\n}"));
      expect(view.state.selection.main.head).toBe(view.state.doc.length);
      expect(calls.filter(c=>c==="request textDocument/onTypeFormatting")).toHaveLength(1);
      expect(calls.findIndex(c=>c.startsWith("didChange"))).toBeLessThan(calls.indexOf("request textDocument/onTypeFormatting"));
    }finally{view.destroy();}
  });
  it("only formats an auto-inserted brace once the user actually types its close",async()=>{
    const {host,calls}=fakeHost({"textDocument/onTypeFormatting":[]});
    vi.mocked(host.start).mockResolvedValue({documentOnTypeFormattingProvider:{firstTriggerCharacter:"}"}});
    const source="fn a() ";
    const view=editor(host,source,false,true);
    try{
      await vi.waitFor(()=>expect(calls.some(c=>c.startsWith("didOpen"))).toBe(true));
      await settle();
      view.dispatch({selection:{anchor:source.length}});
      view.dispatch(insertBracket(view.state,"{")!);
      expect(view.state.doc.toString()).toBe(source+"{}");
      await new Promise(resolve=>setTimeout(resolve,150));
      expect(calls).not.toContain("request textDocument/onTypeFormatting");
      const from=view.state.selection.main.head;
      view.dispatch({changes:{from,insert:"let x=1;"},selection:{anchor:from+8},userEvent:"input.type"});
      const close=insertBracket(view.state,"}");
      expect(close).not.toBeNull();
      view.dispatch(close!);
      await vi.waitFor(()=>expect(calls.filter(c=>c==="request textDocument/onTypeFormatting")).toHaveLength(1));
      expect(view.state.doc.toString()).toBe(source+"{let x=1;}");
    }finally{view.destroy();}
  });
  it("requests only the closest matching brace range when the server does not advertise closing-brace on-type",async()=>{
    const source="fn outside(){let x=2;}\nfn a() {\n    if true {\n        let x=1;\n    \n}";
    const {host,calls}=fakeHost();
    vi.mocked(host.start).mockResolvedValue({documentFormattingProvider:true,documentRangeFormattingProvider:true,documentOnTypeFormattingProvider:{firstTriggerCharacter:"="}});
    const parameters:unknown[]=[];
    host.request=async<T,>(_root:string,_lang:string,method:string,params:unknown)=>{
      calls.push("request "+method);
      if(method==="textDocument/rangeFormatting"){
        parameters.push(params);
        return [{range:{start:{line:3,character:13},end:{line:3,character:13}},newText:" "}] as T;
      }
      return [] as T;
    };
    const view=editor(host,source,false,true);
    try{
      await vi.waitFor(()=>expect(canFormat(view)).toBe(true));
      const from=source.lastIndexOf("\n}");
      view.dispatch({selection:{anchor:from}});
      view.dispatch({changes:{from,insert:"}"},selection:{anchor:from+1},userEvent:"input.type"});
      await vi.waitFor(()=>expect(parameters).toHaveLength(1));
      expect(parameters[0]).toMatchObject({range:{start:{line:2,character:12},end:{line:4,character:5}}});
      await vi.waitFor(()=>expect(view.state.doc.toString()).toBe(source.replace("let x=1;","let x =1;").replace("    \n}","    }\n}")));
      expect(calls).not.toContain("request textDocument/formatting");
    }finally{view.destroy();}
  });
  it("rejects a formatter response touching sibling code, rather than partially or globally formatting",async()=>{
    const source="fn outside(){let x=2;}\nfn a() {\n    let x=1;\n";
    const {host,calls}=fakeHost({"textDocument/rangeFormatting":[
      {range:{start:{line:0,character:12},end:{line:0,character:12}},newText:" "},
      {range:{start:{line:2,character:9},end:{line:2,character:9}},newText:" "},
    ]});
    vi.mocked(host.start).mockResolvedValue({documentFormattingProvider:true,documentRangeFormattingProvider:true});
    const view=editor(host,source,false,true);
    try{
      await vi.waitFor(()=>expect(canFormat(view)).toBe(true));
      view.dispatch({selection:{anchor:source.length}});
      view.dispatch({changes:{from:source.length,insert:"}"},selection:{anchor:source.length+1},userEvent:"input.type"});
      await vi.waitFor(()=>expect(calls).toContain("request textDocument/rangeFormatting"));
      await settle();
      expect(view.state.doc.toString()).toBe(source+"}");
      expect(calls).not.toContain("request textDocument/formatting");
    }finally{view.destroy();}
  });
  it("does not fall back to document formatting when closing-brace/range capabilities are absent",async()=>{
    const {host,calls}=fakeHost();
    vi.mocked(host.start).mockResolvedValue({documentFormattingProvider:true,documentOnTypeFormattingProvider:{firstTriggerCharacter:"="}});
    const view=editor(host,"fn a() {",false,true);
    try{
      await vi.waitFor(()=>expect(canFormat(view)).toBe(true));
      view.dispatch({selection:{anchor:8}});
      view.dispatch({changes:{from:8,insert:"}"},selection:{anchor:9},userEvent:"input.type"});
      await new Promise(done=>setTimeout(done,150));
      expect(calls.filter(c=>c.includes("Formatting"))).toHaveLength(0);
    }finally{view.destroy();}
  });
  it("discards on-type results when a newer edit or explicit format supersedes them",async()=>{
    const {host,calls}=fakeHost();
    vi.mocked(host.start).mockResolvedValue({documentFormattingProvider:true,documentOnTypeFormattingProvider:{firstTriggerCharacter:"}"}});
    let resolve!:(value:unknown)=>void;
    host.request=async<T,>(_root:string,_lang:string,method:string)=>{
      calls.push("request "+method);
      if(method==="textDocument/onTypeFormatting")return new Promise<T>(done=>{resolve=done as (value:unknown)=>void;});
      return [] as T;
    };
    const source="fn a() {\n    let x=1;\n";
    const view=editor(host,source,false,true);
    try{
      await vi.waitFor(()=>expect(canFormat(view)).toBe(true));
      view.dispatch({selection:{anchor:source.length}});
      view.dispatch({changes:{from:source.length,insert:"}"},selection:{anchor:source.length+1},userEvent:"input.type"});
      await vi.waitFor(()=>expect(resolve).toBeTypeOf("function"));
      expect(await formatLanguageDocument(view)).toBe("unchanged");
      resolve([{range:{start:{line:1,character:9},end:{line:1,character:9}},newText:" "}]);
      await settle();
      expect(view.state.doc.toString()).toBe(source+"}");
      view.dispatch({changes:{from:source.length,to:source.length+1,insert:"}"},selection:{anchor:source.length+1},userEvent:"input.type"});
      view.dispatch({changes:{from:source.length+1,insert:"x"},selection:{anchor:source.length+2},userEvent:"input.type"});
      await new Promise(done=>setTimeout(done,150));
      expect(calls.filter(c=>c==="request textDocument/onTypeFormatting")).toHaveLength(1);
      expect(view.state.doc.toString()).toBe(source+"}x");
    }finally{view.destroy();}
  });

  it("applies coarse formatting as separate changes without moving a middle-line cursor",async()=>{
    const source="fn a(){ }\nfn middle() {}\nfn b(){ }";
    const replacement="fn a() {}\nfn middle() {}\nfn b() {}";
    const {host,calls}=fakeHost({"textDocument/formatting":[{range:{start:{line:0,character:0},end:{line:2,character:source.split("\n")[2].length}},newText:replacement}]});
    vi.mocked(host.start).mockResolvedValue({documentFormattingProvider:true,documentRangeFormattingProvider:true});
    const view=editor(host,source);
    try {
      await vi.waitFor(()=>expect(canFormat(view)).toBe(true));
      view.dispatch({changes:{from:source.indexOf("middle")+6,insert:"_new"},selection:{anchor:source.indexOf("middle")+4}});
      const revised=view.state.doc.toString(),next=replacement.replace("middle","middle_new");
      host.request=async<T,>(_root:string,_lang:string,method:string)=>{
        calls.push("request "+method);
        return (method==="textDocument/formatting"?[{range:{start:{line:0,character:0},end:{line:2,character:revised.split("\n")[2].length}},newText:next}]:null) as T;
      };
      expect(await formatLanguageDocument(view)).toBe("applied");
      expect(view.state.doc.toString()).toBe(next);
      expect(view.state.selection.main.head).toBe(next.indexOf("middle")+4);
      expect(calls.findIndex(c=>c.startsWith("didChange"))).toBeLessThan(calls.indexOf("request textDocument/formatting"));
    }finally{view.destroy();}
  });
  it("rejects a stale formatting reply rather than overwriting a newer edit",async()=>{
    const {host}=fakeHost();
    vi.mocked(host.start).mockResolvedValue({documentFormattingProvider:true});
    let resolve!:(value:unknown)=>void;
    host.request=async<T,>(_root:string,_lang:string,method:string)=>{
      if(method!=="textDocument/formatting")return null as T;
      return new Promise<T>(done=>{resolve=done as (value:unknown)=>void;});
    };
    const view=editor(host,"fn a(){}");
    try {
      await vi.waitFor(()=>expect(canFormat(view)).toBe(true));
      const formatting=formatLanguageDocument(view);
      await vi.waitFor(()=>expect(resolve).toBeTypeOf("function"));
      view.dispatch({changes:{from:8,insert:"//new"}});
      resolve([{range:{start:{line:0,character:0},end:{line:0,character:8}},newText:"fn a() {}"}]);
      expect(await formatting).toBe("stale");
      expect(view.state.doc.toString()).toBe("fn a(){}//new");
    }finally{view.destroy();}
  });
  it("keeps unchanged middle selection when a quick fix replaces an entire document",async()=>{
    const source="fn a(){ }\nfn middle() {}\nfn b(){ }",next="fn a() {}\nfn middle() {}\nfn b() {}";
    const {host}=fakeHost({"textDocument/codeAction":[{title:"Fix spacing",kind:"quickfix",edit:{changes:{"file:///w/src/main.rs":[{range:{start:{line:0,character:0},end:{line:2,character:source.split("\n")[2].length}},newText:next}]}}}]});
    vi.mocked(host.start).mockResolvedValue({codeActionProvider:true});
    const view=editor(host,source);
    try {
      await vi.waitFor(()=>expect(canCodeActions(view)).toBe(true));
      view.dispatch({selection:{anchor:source.indexOf("middle")+4}});
      showCodeActions(view);
      await vi.waitFor(()=>expect(view.state.field(codeActionMenu)?.items[0]?.label).toBe("Fix spacing"));
      view.state.field(codeActionMenu)?.items[0]?.onSelect?.();
      await vi.waitFor(()=>expect(view.state.doc.toString()).toBe(next));
      expect(view.state.selection.main.head).toBe(next.indexOf("middle")+4);
    }finally{view.destroy();}
  });

  it("reviews structural same-file contracts before applying",async()=>{
    const source="class Probe {}";
    const {host}=fakeHost({"textDocument/codeAction":[{
      title:"Extract interface IProbe",kind:"refactor.extract.interface",edit:{changes:{"file:///w/src/main.rs":[
        {range:{start:{line:0,character:11},end:{line:0,character:11}},newText:" : IProbe"},
        {range:{start:{line:0,character:source.length},end:{line:0,character:source.length}},newText:"\ninterface IProbe {}"},
      ]}},
    }]});
    vi.mocked(host.start).mockResolvedValue({codeActionProvider:true});
    const dispose=registerRenameDock(),view=editor(host,source);
    try {
      await vi.waitFor(()=>expect(canCodeActions(view)).toBe(true));
      showCodeActions(view);
      await vi.waitFor(()=>expect(view.state.field(codeActionMenu)?.items[0]?.label).toBe("Extract interface IProbe"));
      view.state.field(codeActionMenu)?.items[0]?.onSelect?.();
      await vi.waitFor(()=>expect(getDockRename().edits).toHaveLength(1));
      expect(view.state.doc.toString()).toBe(source);
      expect(getDockRename().request?.caption).toBe("Extract interface IProbe");
      expect(await applyDockRename()).toBe(true);
      expect(view.state.doc.toString()).toBe("class Probe : IProbe {}\ninterface IProbe {}");
    }finally{cancelDockRename();dispose();view.destroy();}
  });

  it.each(["apply","collision","cancel","stale"] as const)("previews a new resource before %s",async(mode)=>{
    const source="mod child { pub fn f() {} }";
    const uri="file:///w/src/main.rs",newUri="file:///w/src/child.rs";
    const create=vi.fn(async(_path:string,_contents:string)=>{if(mode==="collision")throw new Error("destination already exists");});
    const {host:base}=fakeHost({"textDocument/codeAction":[{
      title:"Extract module to file",kind:"refactor.extract",edit:{documentChanges:[
        {kind:"create",uri:newUri},
        {textDocument:{uri:newUri,version:null},edits:[{range:{start:{line:0,character:0},end:{line:0,character:0}},newText:"pub fn f() {}\n",insertTextFormat:1}]},
        {textDocument:{uri,version:1},edits:[{range:{start:{line:0,character:0},end:{line:0,character:source.length}},newText:"mod child;"}]},
      ]},
    }]});
    vi.mocked(base.start).mockResolvedValue({codeActionProvider:true});
    const replace=vi.fn(async()=>{throw new Error("must not write the open buffer");});
    const host:LspHost={...base,workspaceText:()=>({read:async()=>{throw new Error("new file must not be read as existing");},replace,create})};
    const dispose=registerRenameDock(),view=editor(host,source);
    try{
      await vi.waitFor(()=>expect(canCodeActions(view)).toBe(true));
      expect(showCodeActions(view)).toBe(true);
      await vi.waitFor(()=>expect(view.state.field(codeActionMenu)?.items[0]?.label).toBe("Extract module to file"));
      view.state.field(codeActionMenu)?.items[0]?.onSelect?.();
      await vi.waitFor(()=>expect(getDockRename().edits).toHaveLength(2));
      expect(getDockRename().edits?.find(edit=>edit.created)?.uri).toBe(newUri);
      expect(view.state.doc.toString()).toBe(source);
      expect(create).not.toHaveBeenCalled();
      if(mode==="cancel")cancelDockRename();
      else if(mode==="stale"){
        view.dispatch({changes:{from:source.length,insert:" // user change"}});
        expect(await applyDockRename()).toBe(false);
      }else expect(await applyDockRename()).toBe(mode==="apply");
      expect(view.state.doc.toString()).toBe(mode==="apply"?"mod child;":mode==="stale"?source+" // user change":source);
      if(mode==="apply"||mode==="collision")expect(create).toHaveBeenCalledWith("/w/src/child.rs","pub fn f() {}\n");
      else expect(create).not.toHaveBeenCalled();
      expect(replace).not.toHaveBeenCalled();
    }finally{cancelDockRename();dispose();view.destroy();}
  });

  it("discovers an LSP action with raw diagnostics and applies only its text edit",async()=>{
    const {host,notify}=fakeHost();
    vi.mocked(host.start).mockResolvedValue({codeActionProvider:{resolveProvider:true}});
    const diagnostic={range:{start:{line:0,character:0},end:{line:0,character:3}},message:"bad",code:7,data:{opaque:42}};
    const request=vi.fn(async <T,>(_root:string,_lang:string,method:string,params:unknown):Promise<T>=>{
      if(method==="textDocument/codeAction"){
        expect(params).toMatchObject({context:{diagnostics:[diagnostic],triggerKind:1}});
        return [{title:"Fix it",kind:"quickfix",data:{opaque:1}},{title:"Command",command:"unsafe"}] as T;
      }
      if(method==="codeAction/resolve")return {title:"Fix it",kind:"quickfix",edit:{changes:{"file:///w/src/main.rs":[{range:diagnostic.range,newText:"good"}]}}} as T;
      return null as T;
    });
    host.request=async <T,>(root:string,lang:string,method:string,params:unknown):Promise<T> =>
      await request(root,lang,method,params) as T;
    const view=editor(host,"bad");
    try{
      await vi.waitFor(()=>expect(canCodeActions(view)).toBe(true));
      notify({root:"/w",language:"rust",method:"textDocument/publishDiagnostics",params:{uri:"file:///w/src/main.rs",version:1,diagnostics:[diagnostic]}});
      expect(showCodeActions(view)).toBe(true);
      await vi.waitFor(()=>expect(view.state.field(codeActionMenu)?.items.map(item=>item.label)).toEqual(["Fix it"]));
      view.state.field(codeActionMenu)?.items[0]?.onSelect?.();
      await vi.waitFor(()=>expect(view.state.doc.toString()).toBe("good"));
      expect(request.mock.calls.some(([, , method])=>method==="workspace/executeCommand")).toBe(false);
    }finally{view.destroy();}
  });
  it("uses server folding ranges only for the confirmed document revision", async () => {
    const { host, calls } = fakeHost({ "textDocument/foldingRange": [
      { startLine: 0, startCharacter: 2, endLine: 2, endCharacter: 0 },
    ] });
    vi.mocked(host.start).mockResolvedValue({ foldingRangeProvider: true });
    const view = editor(host, "a{\n b\n}");
    try {
      await vi.waitFor(() => expect(foldable(view.state, 0, 2)).toEqual({ from: 2, to: 6 }));
      expect(calls).toContain("request textDocument/foldingRange");
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: "a" } });
      expect(foldable(view.state, 0, 1)).toBeNull();
      await vi.waitFor(() => expect(calls.filter(call => call === "request textDocument/foldingRange")).toHaveLength(2));
      expect(foldable(view.state, 0, 1)).toBeNull();
    } finally { view.destroy(); }
  });
  it("uses the server's sort text to break ties without losing fuzzy filtering", async () => {
    const { host } = fakeHost({ "textDocument/completion": { items: [
      { label: "include_bytes!", sortText: "0002" },
      { label: "print", sortText: "0000" },
      { label: "local helper", filterText: "increment", insertText: "increment()", sortText: "0001" },
      { label: "increment_counter" },
    ] } });
    const view = editor(host, "inc");
    try {
      view.dispatch({ selection: { anchor: 3 } });
      view.focus();
      expect(startCompletion(view)).toBe(true);
      await vi.waitFor(() => expect(currentCompletions(view.state).map((item) => item.label))
        .toEqual(["increment", "include_bytes!", "increment_counter"]));
      expect(selectedCompletion(view.state)?.displayLabel).toBe("local helper");
    } finally { view.destroy(); }
  });

  it("never requests completion against a failed unsaved document sync",async()=>{
    const {host,calls}=fakeHost({"textDocument/completion":[{label:"measurement"}]});
    host.didChange=vi.fn(async()=>{throw new Error("transport failed");});
    const view=editor(host,"");
    try{
      await vi.waitFor(()=>expect(calls.some(call=>call.startsWith("didOpen"))).toBe(true));
      view.dispatch({changes:{from:0,insert:"meas"},selection:{anchor:4},userEvent:"input.type"});
      await vi.waitFor(()=>expect(host.didChange).toHaveBeenCalled());
      await new Promise(resolve=>setTimeout(resolve,200));
      expect(calls).not.toContain("request textDocument/completion");
      expect(currentCompletions(view.state)).toHaveLength(0);
    }finally{view.destroy();}
  });

  it("uses the same symbol renderer for a server's semantic token roles", async () => {
    const { host, calls } = fakeHost({ "textDocument/semanticTokens/full": { data: [0,0,6,0,0] } });
    vi.mocked(host.start).mockResolvedValue({ semanticTokensProvider: { full: true, legend: { tokenTypes: ["struct"] } } });
    const view = editor(host, "Reader");
    try {
      await vi.waitFor(() => {
        expect(view.dom.querySelector(".cm-language-symbol-type")?.textContent).toBe("Reader");
      });
      expect(calls).toContain("request textDocument/semanticTokens/full");
      view.dispatch({ changes: { from: 0, to: 6, insert: "reader" } });
      expect(view.dom.querySelector(".cm-language-symbol-type")).toBeNull();
    } finally { view.destroy(); }
  });


  it("opens the document, sends changes after a pause, closes with the editor", async () => {
    vi.useFakeTimers();
    const { host, calls } = fakeHost();
    const view = editor(host, "fn main() {}");
    await vi.runAllTimersAsync();
    view.dispatch({ changes: { from: 0, insert: "pub " } });
    view.dispatch({ changes: { from: 0, insert: "/// Doc\n" } });
    await vi.advanceTimersByTimeAsync(CHANGE_DEBOUNCE_MS);
    view.destroy();
    await vi.runAllTimersAsync();
    expect(calls).toEqual(["didOpen /w rust /w/src/main.rs 1 fn main() {}", "didChange /w rust /w/src/main.rs 2 /// Doc\npub fn main() {}", "didClose /w rust /w/src/main.rs"]);
  });

  it("puts a server's diagnostics in the Error List", async () => {
    const { host, notify } = fakeHost();
    const view = editor(host, "fn main() {}");
    await settle();
    notify({
      root: "/w",
      language: "rust",
      method: "textDocument/publishDiagnostics",
      params: {
        uri: "file:///w/src/main.rs",
        diagnostics: [{ range: { start: { line: 0, character: 3 }, end: { line: 0, character: 7 } }, message: "unused" }],
      },
    });
    expect(getDiagnostics().map((d) => [d.file, d.line, d.column, d.message, d.origin])).toEqual([["/w/src/main.rs", 1, 4, "unused", "live"]]);
    expect(view.dom.querySelector(".cm-lintRange-error")?.textContent).toBe("main");
    view.destroy();
  });

  it("paints only matching document versions and clears published squiggles", async () => {
    const { host, notify } = fakeHost();
    const view = editor(host, "fn main() {}");
    try {
      await settle();
      const push = (version: number, diagnostics: { range: { start: {line: number; character: number}; end: {line: number; character: number} }; message: string }[]) => notify({
        root: "/w",
        language: "rust",
        method: "textDocument/publishDiagnostics",
        params: { uri: "file:///w/src/main.rs", version, diagnostics },
      });
      const items = [{ range: { start: { line: 0, character: 3 }, end: { line: 0, character: 7 } }, message: "match" }];
      push(0, items);
      expect(view.dom.querySelector(".cm-lintRange-error")).toBeNull();
      expect(getDiagnostics()).toEqual([]);
      push(1, items);
      expect(view.dom.querySelector(".cm-lintRange-error")?.textContent).toBe("main");
      expect(getDiagnostics().map(d => d.message)).toEqual(["match"]);
      push(0, []);
      expect(getDiagnostics().map(d => d.message)).toEqual(["match"]);
      view.dispatch({ changes: { from: 0, insert: "pub " } });
      await new Promise(resolve => setTimeout(resolve, CHANGE_DEBOUNCE_MS + 10));
      push(2, []);
      push(1, items);
      expect(view.dom.querySelector(".cm-lintRange-error")).toBeNull();
      expect(getDiagnostics()).toEqual([]);
    } finally { view.destroy(); }
  });

  it("jumps with Shift+click on a word when enabled", async () => {
    const { host, calls } = fakeHost({
      "textDocument/definition": { uri: "file:///w/src/lib.rs", range: { start: { line: 2, character: 4 }, end: { line: 2, character: 8 } } },
    });
    const view = editor(host, "fn main() { helper(); }    ", true);
    const at = vi.spyOn(view, "posAtCoords");
    const opened: FileOpenRequest[] = [];
    const stop = onOpenFileRequest((request) => opened.push(request));
    try {
      const click = () => {
        const event = new MouseEvent("mousedown", { shiftKey: true, button: 0, bubbles: true, cancelable: true });
        view.contentDOM.dispatchEvent(event);
        return event.defaultPrevented;
      };
      at.mockReturnValue(14);
      expect(click()).toBe(true);
      await vi.waitFor(() => expect(opened).toEqual([{ path: "/w/src/lib.rs", line: 3, column: 5 }]));
      expect(calls).toContain("request textDocument/definition");
    } finally {
      stop();
      view.destroy();
    }
  });

  it("opens a definition on F12", async () => {
    const { host, calls } = fakeHost({
      "textDocument/definition": { uri: "file:///w/src/lib.rs", range: { start: { line: 2, character: 4 }, end: { line: 2, character: 8 } } },
    });
    const opened: FileOpenRequest[] = [];
    const stop = onOpenFileRequest((r) => opened.push(r));
    const view = editor(host, "fn main() { helper(); }");
    view.dispatch({ selection: { anchor: 13 } });
    view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "F12", bubbles: true }));
    await vi.waitFor(() => expect(opened).toEqual([{ path: "/w/src/lib.rs", line: 3, column: 5 }]));
    expect(calls).toContain("request textDocument/definition");
    stop();
    view.destroy();
  });
});

it("applies Rust's completion and accompanying import in one editor update", () => {
  const view = new EditorView({ state: EditorState.create({ doc: "fn main() { MapOld }" }) });
  try {
    const edit = { start: { line: 0, character: 12 }, end: { line: 0, character: 18 } };
    const importAt = { line: 0, character: 0 };
    const result = toCompletions(view.state.doc, [
      {
        label: "HashMap",
        textEdit: { range: edit, newText: "HashMap" },
        additionalTextEdits: [{ range: { start: importAt, end: importAt }, newText: "use std::collections::HashMap;\n" }],
      },
      {
        label: "Broken overlapping edit", textEdit: { range: edit, newText: "Other" },
        additionalTextEdits: [{ range: edit, newText: "must not apply" }],
      },
    ], 12, 15);
    expect(result.options.map((option) => option.label)).toEqual(["HashMap"]);
    const option = result.options[0];
    if (typeof option.apply !== "function") throw new Error("Missing Rust edit");
    option.apply(view, option, result.from, 15);
    expect(view.state.doc.toString()).toBe("use std::collections::HashMap;\nfn main() { HashMap }");
    expect(view.state.selection.main.head).toBe(view.state.doc.length - 2);
    // A result from an earlier document must not repeat its edit.
    option.apply(view, option, result.from, 15);
    expect(view.state.doc.lines).toBe(2);
  } finally { view.destroy(); }
});

it("does not retry or send requests for an editor that never opened on a server", async () => {
  const { host, calls } = fakeHost();
  vi.mocked(host.start).mockRejectedValue(new Error("not installed"));
  const view = editor(host, "fn main() { helper(); }");
  try {
    await settle();
    vi.spyOn(view, "posAtCoords").mockReturnValue(13);
    for (let i = 0; i < 2; i++) {
      view.dispatch({ selection: { anchor: 13 } });
      view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "F12", bubbles: true }));
      await settle();
    }
    expect(host.start).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([]);
  } finally { view.destroy(); }
});

it("keeps declaration text out of ordinary rows and preserves overload disambiguation", async () => {
  const result = toCompletions(Text.of(["inc"]), [
    { label: "include_bytes!", filterText: "include_bytes", detail: "macro_rules! include_bytes" },
    { label: "increment", detail: "(x: i32)" },
    { label: "increment", detail: "(x: i64)" },
  ], 0, 3);
  const [macro, first, second] = result.options;
  expect(macro.displayLabel).toBe("include_bytes!");
  expect(macro.detail).toBeUndefined();
  expect(result.getMatch(macro, [0, 3])).toEqual([0, 3]);
  expect([first.detail, second.detail]).toEqual(["(x: i32)", "(x: i64)"]);
  if (typeof macro.info !== "function") throw new Error("Missing declaration");
  const panel = await macro.info(macro) as HTMLElement;
  expect(panel.querySelector(".sp-completion-heading")?.textContent).toBe("include_bytes!");
  expect(panel.querySelector(".sp-completion-declaration")?.textContent).toBe("macro_rules! include_bytes");
});

it("resolves documentation once and keeps the original insertion", async () => {
  const candidate = { label: "include_bytes!", detail: "macro_rules! include_bytes", insertText: "include_bytes!(\"file\")", data: { id: 17 } };
  const resolve = vi.fn(async () => ({
    ...candidate, insertText: "do not insert this",
    documentation: { kind: "markdown" as const, value: "Includes a file as a **byte array**." },
  }));
  const view = new EditorView({ state: EditorState.create({ doc: "inc" }) });
  try {
    const { options: [option] } = toCompletions(view.state.doc, [candidate], 0, 3, resolve);
    expect(resolve).not.toHaveBeenCalled();
    if (typeof option.info !== "function" || typeof option.apply !== "function") throw new Error("Missing completion");
    for (let i = 0; i < 2; i++) {
      const panel = await option.info(option) as HTMLElement;
      expect(panel.querySelector("strong")?.textContent).toBe("byte array");
      expect(panel.querySelector("code")?.textContent).toBe(candidate.detail);
    }
    expect(resolve).toHaveBeenCalledExactlyOnceWith(candidate);
    option.apply(view, option, 0, 3);
    expect(view.state.doc.toString()).toBe(candidate.insertText);
  } finally { view.destroy(); }
});

it("keeps the original declaration if a documentation request fails", async () => {
  const item = { label: "example", detail: "example(value)" };
  const { options: [option] } = toCompletions(Text.of([""]), [item], 0, 0, async () => {
    throw new Error("Language server stopped");
  });
  if (typeof option.info !== "function") throw new Error("Missing declaration");
  const panel = await option.info(option) as HTMLElement;
  expect(panel.querySelector("code")?.textContent).toBe(item.detail);
});

it("passes exact same-session semantic roles to each distinct completion pane", async () => {
  const declaration = "fn read(read: Input) -> Output";
  const { languageSymbols, showLanguageSymbols } = await import("./languageSymbols");
  const source = new EditorView({ state: EditorState.create({ doc: declaration, extensions: [languageSymbols] }) });
  showLanguageSymbols(source, declaration, [
    { from: 3, to: 7, kind: "method" }, { from: 8, to: 12, kind: "parameter" },
    { from: 14, to: 19, kind: "type" }, { from: 24, to: 30, kind: "type" },
  ]);
  const caller = EditorState.create({ doc: "re" });
  try {
    const { options } = toCompletions(caller.doc, [
      { label: "read", kind: 2, detail: declaration, labelDetails: { detail: "(read: Input) -> Output" }, documentation: "First overload." },
      { label: "read", kind: 2, detail: "fn read() -> Output", labelDetails: { detail: "() -> Output" }, documentation: "Second overload." },
    ], 0, 2, undefined, () => caller, () => [source.state]);
    const [first, second] = options;
    if (typeof first.info !== "function" || typeof second.info !== "function") throw new Error("Missing pane");
    const a = await first.info(first) as HTMLElement;
    const b = await second.info(second) as HTMLElement;
    expect(a.querySelector("pre .cm-language-symbol-method")?.textContent).toBe("read");
    expect(a.querySelector("pre .cm-language-symbol-parameter")?.textContent).toBe("read");
    expect(b.querySelector("pre .cm-language-symbol-parameter")).toBeNull();
    expect(b.querySelector("pre .cm-language-symbol-method")?.textContent).toBe("read");
  } finally { source.destroy(); }
});

it("colors a completion using a sibling LSP document and navigates to its exact selection", async () => {
  const declaration = "fn read(read: Input) -> Output";
  const location = {
    targetUri: "file:///w/src/lib.rs",
    targetRange: { start: { line: 0, character: 0 }, end: { line: 0, character: declaration.length } },
    targetSelectionRange: { start: { line: 0, character: 3 }, end: { line: 0, character: 7 } },
  };
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({
    definitionProvider: true,
    completionProvider: {},
    semanticTokensProvider: { full: true, legend: { tokenTypes: ["method", "parameter", "type"] } },
  });
  host.request = async <T,>(root: string, _language: string, method: string, params: unknown) => {
    const uri = (params as { textDocument?: { uri?: string } }).textDocument?.uri;
    if (method === "textDocument/semanticTokens/full") return { data: uri?.endsWith("lib.rs") ?
      [0,3,4,0,0, 0,5,4,1,0, 0,6,5,2,0, 0,10,6,2,0] : [] } as T;
    if (method === "textDocument/completion") return [{ label: "read", kind: 2, detail: declaration,
      labelDetails: { detail: "(read: Input) -> Output" }, documentation: "Reads." }] as T;
    if (method === "textDocument/definition" && root === "/w") return [location] as T;
    return null as T;
  };
  const session = lspSession(host, "/w", "rust");
  const source = new EditorView({ state: EditorState.create({ doc: declaration, extensions: lspExtension(session, "/w/src/lib.rs") }), parent: document.body });
  const caller = editor(host, "re");
  const opened: FileOpenRequest[] = [];
  const stop = onOpenFileRequest((request) => opened.push(request));
  try {
    await vi.waitFor(() => expect(source.dom.querySelector(".cm-language-symbol-parameter")?.textContent).toBe("read"));
    caller.dispatch({ selection: { anchor: 2 } });
    caller.focus();
    startCompletion(caller);
    await vi.waitFor(() => expect(currentCompletions(caller.state).map((item) => item.label)).toEqual(["read"]));
    const option = currentCompletions(caller.state)[0];
    if (typeof option.info !== "function") throw new Error("Missing info");
    expect((await option.info(option) as HTMLElement).querySelector("pre .cm-language-symbol-parameter")?.textContent).toBe("read");
    source.dispatch({ changes: { from: 14, to: 19, insert: "Other" } });
    expect((await option.info(option) as HTMLElement).querySelector("pre .cm-language-symbol-parameter")).toBeNull();
    caller.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "F12", bubbles: true }));
    await vi.waitFor(() => expect(opened).toEqual([{ path: "/w/src/lib.rs", line: 1, column: 4 }]));
  } finally { stop(); caller.destroy(); source.destroy(); }
});

it("refreshes unchanged sibling semantic tokens after an LSP document change or close", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ semanticTokensProvider: { full: true, legend: { tokenTypes: ["class", "enum"] } } });
  let type = 0;
  host.didChange = vi.fn(async () => { type = 1; });
  host.didClose = vi.fn(async () => { type = 0; });
  host.request = async <T,>(_root: string, _language: string, method: string) =>
    (method === "textDocument/semanticTokens/full" ? { data: [0,0,6,type,0] } : null) as T;
  const session = lspSession(host, "/w", "rust");
  const source = new EditorView({ state: EditorState.create({ doc: "Reader", extensions: lspExtension(session, "/w/src/lib.rs") }), parent: document.body });
  const caller = editor(host, "Reader");
  try {
    await vi.waitFor(() => expect(caller.dom.querySelector(".cm-language-symbol-type")?.textContent).toBe("Reader"));
    const original = caller.state.doc;
    source.dispatch({ changes: { from: 0, to: 6, insert: "Writer" } });
    await vi.waitFor(() => expect(caller.dom.querySelector(".cm-language-symbol-enum")?.textContent).toBe("Reader"));
    expect(caller.state.doc).toBe(original);
    source.destroy();
    await vi.waitFor(() => expect(caller.dom.querySelector(".cm-language-symbol-type")?.textContent).toBe("Reader"));
  } finally { caller.destroy(); if (source.dom.isConnected) source.destroy(); }
});

it("routes server-initiated semantic refresh only to open views of that workspace and language", async () => {
  const { host, notify } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ semanticTokensProvider: { full: true, legend: { tokenTypes: ["class", "enum"] } } });
  let type = 0;
  const calls: string[] = [];
  host.request = async <T,>(root: string, language: string, method: string) => {
    if (method !== "textDocument/semanticTokens/full") return null as T;
    calls.push(root + ":" + language);
    return { data: [0,0,6,type,0] } as T;
  };
  const make = (root: string, language: string, file: string) => new EditorView({
    state: EditorState.create({ doc: "Reader", extensions: lspExtension(lspSession(host, root, language), root + "/" + file) }),
    parent: document.body,
  });
  const a = make("/w", "lang-a", "a.txt");
  const b = make("/w", "lang-a", "b.txt");
  const otherRoot = make("/other", "lang-a", "a.txt");
  const otherLanguage = make("/w", "lang-b", "b.txt");
  const views = [a, b, otherRoot, otherLanguage];
  try {
    await vi.waitFor(() => {
      for (const view of views) expect(view.dom.querySelector(".cm-language-symbol-type")?.textContent).toBe("Reader");
    });
    calls.length = 0;
    type = 1;
    const original = a.state.doc;
    notify({ root: "/w", language: "lang-a", method: "workspace/semanticTokens/refresh", params: null });
    await vi.waitFor(() => {
      for (const view of [a, b]) expect(view.dom.querySelector(".cm-language-symbol-enum")?.textContent).toBe("Reader");
    });
    expect(a.state.doc).toBe(original);
    for (const view of [otherRoot, otherLanguage]) expect(view.dom.querySelector(".cm-language-symbol-type")?.textContent).toBe("Reader");
    expect(calls).toEqual(["/w:lang-a", "/w:lang-a"]);
  } finally { views.forEach(view => view.destroy()); }
});

it("isolates Error List entries between independent LSP hosts and ignores stopped sessions", async () => {
  const first = fakeHost();
  const second = fakeHost();
  const a = editor(first.host, "Reader");
  const b = editor(second.host, "Reader");
  const event = (message: string): LspNotification => ({
    root: "/w", language: "rust", method: "textDocument/publishDiagnostics",
    params: { uri: "file:///w/src/main.rs", version: 1, diagnostics: [{
      range: { start: {line: 0, character: 0}, end: {line: 0, character: 6} }, message,
    }] },
  });
  try {
    await settle();
    first.notify(event("first"));
    second.notify(event("second"));
    expect(getDiagnostics().map(d => d.message).sort()).toEqual(["first", "second"]);
    await lspSession(first.host, "/w", "rust").stop();
    first.notify(event("late"));
    expect(getDiagnostics().map(d => d.message)).toEqual(["second"]);
  } finally { a.destroy(); b.destroy(); }
});

it("never restores stale semantic roles after a server refresh supersedes an in-flight reply", async () => {
  const { host, notify } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ semanticTokensProvider: { full: true, legend: { tokenTypes: ["class", "enum"] } } });
  let calls = 0;
  let finishOld!: (result: unknown) => void;
  host.request = async <T,>(_root: string, _language: string, method: string) => {
    if (method !== "textDocument/semanticTokens/full") return null as T;
    if (++calls === 1) return new Promise<T>(resolve => { finishOld = result => resolve(result as T); });
    return { data: [0,0,6,1,0] } as T;
  };
  const view = editor(host, "Reader");
  try {
    await vi.waitFor(() => expect(calls).toBe(1));
    notify({ root: "/w", language: "rust", method: "workspace/semanticTokens/refresh", params: null });
    await vi.waitFor(() => expect(view.dom.querySelector(".cm-language-symbol-enum")?.textContent).toBe("Reader"));
    finishOld({ data: [0,0,6,0,0] });
    await settle();
    expect(view.dom.querySelector(".cm-language-symbol-type")).toBeNull();
    expect(view.dom.querySelector(".cm-language-symbol-enum")?.textContent).toBe("Reader");
  } finally { view.destroy(); }
});

it("highlights only occurrences returned by the language server, not equal text", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ documentHighlightProvider: true });
  const position = (character: number) => ({ line: 0, character });
  let requests = 0;
  host.request = async <T,>(_root: string, _language: string, method: string) => {
    if (method !== "textDocument/documentHighlight") return null as T;
    requests++;
    return [
      { range: { start: position(0), end: position(6) }, kind: 3 },
      { range: { start: position(7), end: position(13) }, kind: 2 },
      { range: { start: position(90), end: position(100) } }, // invalid range
    ] as T;
  };
  const session = lspSession(host, "/w", "rust");
  const parent = document.body.appendChild(document.createElement("div"));
  const view = new EditorView({
    state: EditorState.create({ doc: "Reader Reader Reader", extensions: [basicSetup, lspExtension(session, "/w/src/main.rs")] }),
    parent,
  });
  try {
    view.dispatch({ selection: { anchor: 2 } });
    await vi.waitFor(() => expect(view.dom.querySelectorAll(".cm-lsp-highlight")).toHaveLength(2));
    expect(view.dom.querySelector(".cm-lsp-highlight-write")?.textContent).toBe("Reader");
    expect(view.dom.querySelectorAll(".cm-lsp-highlight").item(1)?.textContent).toBe("Reader");
    view.dispatch({ selection: { anchor: 0, head: 6 } });
    expect(view.dom.querySelectorAll(".cm-lsp-highlight")).toHaveLength(0);
    await vi.waitFor(() => expect(view.dom.querySelectorAll(".cm-lsp-highlight")).toHaveLength(2));
    expect(view.dom.querySelectorAll(".cm-selectionMatch")).toHaveLength(0);
    view.dispatch({ selection: { anchor: 6, head: 0 } });
    await vi.waitFor(() => expect(view.dom.querySelectorAll(".cm-lsp-highlight")).toHaveLength(2));
    const previous = requests;
    view.dispatch({ selection: { anchor: 0, head: 3 } });
    await vi.waitFor(() => expect(requests).toBeGreaterThan(previous));
    await settle();
    expect(view.dom.querySelectorAll(".cm-lsp-highlight,.cm-selectionMatch")).toHaveLength(0);
  } finally { view.destroy(); parent.remove(); }
});

it("drops delayed occurrence results after the cursor moves", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ documentHighlightProvider: true });
  let first: ((v: unknown) => void) | undefined;
  const range = (from: number, to: number) => ({ range: { start: {line: 0, character: from}, end: {line: 0, character: to} } });
  host.request = async <T,>(_root: string, _language: string, method: string, params: unknown) => {
    if (method !== "textDocument/documentHighlight") return null as T;
    const pos = (params as {position: {character: number}}).position.character;
    if (pos === 2) return new Promise<T>(resolve => { first = value => resolve(value as T); });
    return [range(7, 13)] as T;
  };
  const view = editor(host, "Reader OtherX");
  try {
    view.dispatch({ selection: { anchor: 2 } });
    await vi.waitFor(() => expect(first).toBeTypeOf("function"));
    view.dispatch({ selection: { anchor: 9 } });
    await vi.waitFor(() => expect(view.dom.querySelector(".cm-lsp-highlight")?.textContent).toBe("OtherX"));
    first!([range(0, 6)]);
    await settle();
    expect(view.dom.querySelector(".cm-lsp-highlight")?.textContent).toBe("OtherX");
  } finally { view.destroy(); }
});

it("does not navigate on a definition reply from an edited buffer", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ definitionProvider: true });
  let finish!: (value: unknown) => void;
  host.request = async <T,>(_root: string, _language: string, method: string) => {
    if (method !== "textDocument/definition") return null as T;
    return new Promise<T>(resolve => { finish = value => resolve(value as T); });
  };
  const view = editor(host, "Reader");
  const opened: FileOpenRequest[] = [];
  const stop = onOpenFileRequest(request => opened.push(request));
  try {
    view.dispatch({ selection: { anchor: 2 } });
    view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "F12", bubbles: true }));
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    view.dispatch({ changes: { from: 0, to: 6, insert: "OtherX" } });
    finish({ uri: "file:///w/old.rs", range: { start: {line: 0, character: 0}, end: {line: 0, character: 6} } });
    await settle();
    expect(opened).toEqual([]);
  } finally { stop(); view.destroy(); }
});

it("only follows the newest F12 reply and ignores navigation after the cursor moves", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ definitionProvider: true });
  const replies: ((value: unknown) => void)[] = [];
  host.request = async <T,>(_root: string, _language: string, method: string) => {
    if (method !== "textDocument/definition") return null as T;
    return new Promise<T>(resolve => { replies.push(value => resolve(value as T)); });
  };
  const view = editor(host, "Reader Other");
  const opened: FileOpenRequest[] = [];
  const stop = onOpenFileRequest(request => opened.push(request));
  const result = (name: string) => ({ uri: "file:///w/" + name + ".rs", range: { start: { line: 0, character: 0 }, end: { line: 0, character: 6 } } });
  const f12 = () => view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "F12", bubbles: true }));
  try {
    view.dispatch({ selection: { anchor: 2 } });
    f12();
    await vi.waitFor(() => expect(replies).toHaveLength(1));
    f12();
    await vi.waitFor(() => expect(replies).toHaveLength(2));
    replies[1](result("new"));
    await vi.waitFor(() => expect(opened).toEqual([{ path: "/w/new.rs", line: 1, column: 1 }]));
    replies[0](result("old"));
    await settle();
    expect(opened).toHaveLength(1);

    f12();
    await vi.waitFor(() => expect(replies).toHaveLength(3));
    view.dispatch({ selection: { anchor: 9 } });
    replies[2](result("late"));
    await settle();
    expect(opened).toHaveLength(1);
  } finally { stop(); view.destroy(); }
});

it("rejects a document highlight that splits a surrogate pair", async () => {
  const { host } = fakeHost({ "textDocument/documentHighlight": [
    { range: { start: {line: 0, character: 1}, end: {line: 0, character: 2} } },
    { range: { start: {line: 0, character: 2}, end: {line: 0, character: 8} } },
  ] });
  vi.mocked(host.start).mockResolvedValue({ documentHighlightProvider: true });
  const view = editor(host, "💡Reader");
  try {
    await vi.waitFor(() => expect(view.dom.querySelector(".cm-lsp-highlight")?.textContent).toBe("Reader"));
    expect(view.dom.querySelectorAll(".cm-lsp-highlight")).toHaveLength(1);
  } finally { view.destroy(); }
});

it("finds semantic references with Shift-F12 and opens the grouped results model", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ referencesProvider: true });
  const result = [
    { uri: "file:///w/src/main.rs", range: { start: {line: 0, character: 0}, end: {line: 0, character: 6} } },
    { uri: "file:///w/src/main.rs", range: { start: {line: 0, character: 7}, end: {line: 0, character: 13} } },
    { uri: "file:///other/external.rs", range: { start: {line: 5, character: 2}, end: {line: 5, character: 8} } },
  ];
  let received: unknown;
  host.request = async <T,>(_root: string, _language: string, method: string, params: unknown) => {
    if (method !== "textDocument/references") return null as T;
    received = params;
    return result as T;
  };
  const { getFindResults, clearFindResults } = await import("../search/findStore");
  const view = editor(host, "Reader Reader");
  try {
    await settle();
    view.dispatch({ selection: { anchor: 2 } });
    view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "F12", shiftKey: true, bubbles: true }));
    await vi.waitFor(() => expect(getFindResults().references?.count).toBe(3));
    expect(received).toEqual({ textDocument: {uri:"file:///w/src/main.rs"}, position:{line:0,character:2}, context:{includeDeclaration:true} });
    const files = getFindResults().files;
    const main = files.find(f => f.path === "/w/src/main.rs");
    expect(main?.hits.map(h => [h.line,h.column,h.text,h.ranges])).toEqual([
      [1,1,"Reader Reader",[[0,6]]], [1,8,"Reader Reader",[[7,13]]],
    ]);
    expect(files.find(f => f.path === "/other/external.rs")?.hits[0]).toEqual({line:6,column:3,text:"",ranges:[]});
  } finally { clearFindResults(); view.destroy(); }
});

it("never restores cancelled or stale semantic reference results", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ referencesProvider: true });
  let finish!: (value: unknown) => void;
  host.request = async <T,>(_root: string, _language: string, method: string) => {
    if (method !== "textDocument/references") return null as T;
    return new Promise<T>(resolve => { finish = value => resolve(value as T); });
  };
  const { getFindResults, clearFindResults } = await import("../search/findStore");
  const view = editor(host, "Reader");
  try {
    await settle();
    view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "F12", shiftKey: true, bubbles: true }));
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    clearFindResults();
    finish([{ uri: "file:///w/src/main.rs", range: { start: {line:0,character:0}, end:{line:0,character:6} } }]);
    await settle();
    expect(getFindResults().references).toBeNull();
    expect(getFindResults().files).toEqual([]);
  } finally { clearFindResults(); view.destroy(); }
});

it("renders CodeLens as local block widgets and searches the declaration without moving the caret", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ referencesProvider: true, codeLensProvider: { resolveProvider: false } });
  let received: unknown;
  const lens = (line: number, character: number, count: number) => ({
    range: { start: {line, character}, end: {line, character: character + 1} },
    command: { title: `References: ${count}`, command: "substrate.findReferences", arguments: [count] },
  });
  host.request = async <T,>(_root: string, _language: string, method: string, params: unknown) => {
    if (method === "textDocument/codeLens") return [lens(0, 3, 1), lens(2, 3, 100), lens(99, 0, 99)] as T;
    if (method !== "textDocument/references") return null as T;
    received = params;
    return [{ uri: "file:///w/src/main.rs", range: { start: {line: 1, character: 0}, end: {line: 1, character: 1} } }] as T;
  };
  const { getFindResults, clearFindResults } = await import("../search/findStore");
  const { codeLensRows } = await import("./codeLens");
  const view = editor(host, "fn A() {}\nA();\nfn B() {}");
  try {
    await vi.waitFor(() => expect(view.dom.querySelectorAll(".cm-lsp-code-lens")).toHaveLength(2));
    const links = [...view.dom.querySelectorAll<HTMLButtonElement>(".cm-lsp-code-lens-link")];
    expect(links.map(link => link.textContent)).toEqual(["References: 1", "References: 99+"]);
    const positions: number[] = [];
    view.state.field(codeLensRows).between(0, view.state.doc.length, (from) => { positions.push(from); });
    expect(positions).toEqual([0, view.state.doc.line(3).from]);
    view.dispatch({ selection: {anchor: view.state.doc.length} });
    links[0].click();
    await vi.waitFor(() => expect(getFindResults().references?.count).toBe(1));
    expect(received).toEqual({ textDocument: {uri:"file:///w/src/main.rs"}, position:{line:0,character:3}, context:{includeDeclaration:false} });
    expect(view.state.selection.main.head).toBe(view.state.doc.length);
    view.dispatch({ changes: {from: 0, insert: "// changed\n"} });
    expect(view.state.field(codeLensRows).size).toBe(2);
    expect([...view.dom.querySelectorAll<HTMLButtonElement>(".cm-lsp-code-lens-link")].map(link => link.textContent))
      .toEqual(["References: …", "References: …"]);
    expect(view.dom.querySelectorAll(".cm-lsp-code-lens-link:disabled")).toHaveLength(2);
  } finally { clearFindResults(); view.destroy(); }
});

it("discards a delayed CodeLens response from an earlier document revision", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ codeLensProvider: {} });
  let finish!: (value: unknown) => void;
  host.request = async <T,>(_root: string, _language: string, method: string) => {
    if (method !== "textDocument/codeLens") return null as T;
    return new Promise<T>(resolve => { finish = value => resolve(value as T); });
  };
  const view = editor(host, "fn A() {}");
  try {
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    view.dispatch({ changes: { from: 0, insert: "// edit\n" } });
    finish([{ range: { start: {line:0,character:3}, end:{line:0,character:4} }, command: { title:"References: 99", command:"substrate.findReferences", arguments:[99] } }]);
    await settle();
    expect(view.dom.querySelectorAll(".cm-lsp-code-lens")).toHaveLength(0);
  } finally { view.destroy(); }
});

it("refreshes CodeLens in the matching workspace and language without repainting other views", async () => {
  const { host, notify } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ codeLensProvider: {} });
  let count = 1;
  const calls: string[] = [];
  host.request = async <T,>(root: string, language: string, method: string) => {
    if (method !== "textDocument/codeLens") return null as T;
    calls.push(root + ":" + language);
    return [{
      range: { start: {line: 0, character: 3}, end: {line: 0, character: 4} },
      command: { title: "References", command: "substrate.findReferences", arguments: [count] },
    }] as T;
  };
  const make = (root: string, language: string, file: string) => new EditorView({
    state: EditorState.create({
      doc: "fn A() {}", extensions: lspExtension(lspSession(host, root, language), root + "/" + file),
    }),
    parent: document.body,
  });
  const a = make("/w", "lang-a", "a.txt");
  const b = make("/w", "lang-a", "b.txt");
  const otherRoot = make("/other", "lang-a", "a.txt");
  const otherLanguage = make("/w", "lang-b", "b.txt");
  const views = [a, b, otherRoot, otherLanguage];
  const label = (view: EditorView) => view.dom.querySelector(".cm-lsp-code-lens-link")?.textContent;
  try {
    await vi.waitFor(() => {
      for (const view of views) expect(label(view)).toBe("References: 1");
    });
    calls.length = 0;
    count = 120;
    const doc = a.state.doc;
    notify({root: "/w", language: "lang-a", method: "workspace/codeLens/refresh", params: null});
    await vi.waitFor(() => {
      for (const view of [a, b]) expect(label(view)).toBe("References: 99+");
    });
    expect(a.state.doc).toBe(doc);
    expect(label(otherRoot)).toBe("References: 1");
    expect(label(otherLanguage)).toBe("References: 1");
    expect(calls).toEqual(["/w:lang-a", "/w:lang-a"]);
  } finally { views.forEach(view => view.destroy()); }
});

it("discards a CodeLens reply superseded by a server refresh on the same document", async () => {
  const { host, notify } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ codeLensProvider: {} });
  let calls = 0;
  let finishOld!: (result: unknown) => void;
  const lenses = (count: number) => [{
    range: { start: {line: 0, character: 3}, end: {line: 0, character: 4} },
    command: { title: "References", command: "substrate.findReferences", arguments: [count] },
  }];
  host.request = async <T,>(_root: string, _language: string, method: string) => {
    if (method !== "textDocument/codeLens") return null as T;
    if (++calls === 1) return new Promise<T>(resolve => { finishOld = result => resolve(result as T); });
    return lenses(7) as T;
  };
  const view = editor(host, "fn A() {}");
  try {
    await vi.waitFor(() => expect(finishOld).toBeTypeOf("function"));
    notify({root: "/w", language: "rust", method: "workspace/codeLens/refresh", params: null});
    await vi.waitFor(() => expect(view.dom.querySelector(".cm-lsp-code-lens-link")?.textContent).toBe("References: 7"));
    finishOld(lenses(99));
    await settle();
    expect(view.dom.querySelector(".cm-lsp-code-lens-link")?.textContent).toBe("References: 7");
  } finally { view.destroy(); }
});

it("maps only declared client commands to reference searches and validates the target document", async () => {
  const { host } = fakeHost();
  host.languages = async () => [{ id: "rust", extensions: ["rs"], fileNames: [], hasServer: true, clientCommands: { "example.references": "showReferences" } }];
  vi.mocked(host.start).mockResolvedValue({
    referencesProvider: true, codeLensProvider: {},
    executeCommandProvider: { commands: ["example.references"] },
  });
  const docUri = "file:///w/src/main.rs";
  const position = {line: 0, character: 3};
  const location = {uri: docUri, range: {start: {line:1,character:0}, end: {line:1,character:1}}};
  const lens = (command: string, uri = docUri, pos = position) => ({
    range: { start: position, end: {line:0,character:4} },
    command: { title: "References", command, arguments: [uri, pos, [location]] },
  });
  let received: unknown;
  host.request = async <T,>(_root: string, _language: string, method: string, params: unknown) => {
    if (method === "textDocument/codeLens") return [
      lens("example.references"),
      lens("unknown.references"),
      lens("example.references", "file:///other.rs"),
      lens("example.references", docUri, {line:0,character:999}),
      { ...lens("example.references"), command: { title: "Bad reference list", command: "example.references", arguments: [docUri, position, [123]] } },
    ] as T;
    if (method === "textDocument/references") {
      received = params;
      return [location] as T;
    }
    return null as T;
  };
  const { getFindResults, clearFindResults } = await import("../search/findStore");
  const view = editor(host, "fn A() {}\nA()");
  try {
    await vi.waitFor(() => expect(view.dom.querySelectorAll(".cm-lsp-code-lens-link")).toHaveLength(1));
    const link = view.dom.querySelector<HTMLButtonElement>(".cm-lsp-code-lens-link");
    expect(link?.textContent).toBe("References: 1");
    link?.click();
    await vi.waitFor(() => expect(getFindResults().references?.count).toBe(1));
    expect(received).toEqual({ textDocument: {uri:docUri}, position, context:{includeDeclaration:false} });
  } finally { clearFindResults(); view.destroy(); }
});


it("uses generic inlay hints over the visible LSP range without editing source text", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ inlayHintProvider: true });
  const source = "let 😀x = 1;";
  let received: unknown;
  host.request = async <T,>(_root: string, _language: string, method: string, params: unknown) => {
    if (method !== "textDocument/inlayHint") return null as T;
    received = params;
    return [
      { position: { line:0, character:7 }, label: [{value: ": "}, {value: "int"}], kind:1, paddingLeft:true },
      { position: { line:0, character:5 }, label:"invalid surrogate" },
      { position: { line:1, character:0 }, label:"invalid line" },
      { position: { line:0, character:99 }, label:"invalid column" },
      { position: { line:0, character:7 }, label:"split\nline" },
    ] as T;
  };
  const view = editor(host, source);
  try {
    await vi.waitFor(() => expect(view.dom.querySelector(".cm-lsp-inlay-type")?.textContent).toBe(": int"));
    expect(view.dom.querySelectorAll(".cm-lsp-inlay-hint")).toHaveLength(1);
    expect(received).toEqual({ textDocument: {uri:"file:///w/src/main.rs"}, range:{start:{line:0,character:0},end:{line:0,character:source.length}} });
    expect(view.state.doc.toString()).toBe(source);
    view.dispatch({changes:{from:0,insert:"// edit\n"}});
    expect(view.dom.querySelectorAll(".cm-lsp-inlay-hint")).toHaveLength(1);
    expect(view.dom.querySelector(".cm-lsp-inlay-type")?.textContent).toBe(": int");
  } finally { view.destroy(); }
});

it("ignores stale inlay hints after a server refresh, and does not request unsupported hints", async () => {
  const { host, notify } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ inlayHintProvider: {} });
  let calls = 0;
  let finishOld!: (result: unknown) => void;
  const hints = (label: string) => [{position:{line:0,character:3},label,kind:2}];
  host.request = async <T,>(_root: string, _language: string, method: string) => {
    if (method !== "textDocument/inlayHint") return null as T;
    if (++calls === 1) return new Promise<T>(resolve => { finishOld = result => resolve(result as T); });
    return hints("parameter:") as T;
  };
  const view = editor(host, "call(1)");
  const unsupported = fakeHost();
  const other = editor(unsupported.host, "call(1)");
  try {
    await vi.waitFor(() => expect(finishOld).toBeTypeOf("function"));
    notify({root:"/w",language:"rust",method:"workspace/inlayHint/refresh",params:null});
    await vi.waitFor(() => expect(view.dom.querySelector(".cm-lsp-inlay-parameter")?.textContent).toBe("parameter:"));
    finishOld(hints("stale:"));
    await settle();
    expect(view.dom.querySelector(".cm-lsp-inlay-parameter")?.textContent).toBe("parameter:");
    expect(unsupported.calls).not.toContain("request textDocument/inlayHint");
    expect(other.dom.querySelectorAll(".cm-lsp-inlay-hint")).toHaveLength(0);
  } finally { view.destroy(); other.destroy(); }
});

it("F2 requests a server rename, previews edits, then applies them only after confirmation", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ renameProvider: {prepareProvider:true} });
  const symbol = (character: number) => ({start:{line:0,character},end:{line:0,character:character+1}});
  let renameParams: unknown;
  host.request = async <T,>(_root: string,_language: string, method: string,params:unknown) => {
    if (method === "textDocument/prepareRename") return {range:symbol(0),placeholder:"x"} as T;
    if (method === "textDocument/rename") {
      renameParams = params;
      return {documentChanges:[{textDocument:{uri:"file:///w/src/main.rs",version:1},edits:[{range:symbol(0),newText:"value"},{range:symbol(4),newText:"value"}]}]} as T;
    }
    return null as T;
  };
  const view=editor(host,"x + x");
  try {
    await settle();
    view.contentDOM.dispatchEvent(new KeyboardEvent("keydown",{key:"F2",bubbles:true}));
    await vi.waitFor(()=>expect(view.dom.querySelector(".sp-rename-prompt input")).not.toBeNull());
    const form=view.dom.querySelector<HTMLFormElement>(".sp-rename-prompt")!;
    const input=form.querySelector("input")!;
    expect(input.value).toBe("x");
    input.value="value";input.dispatchEvent(new Event("input",{bubbles:true}));
    form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
    await vi.waitFor(()=>expect(form.querySelector("button[type=submit]")?.textContent).toBe("Apply"));
    expect(view.state.doc.toString()).toBe("x + x");
    expect(renameParams).toEqual({textDocument:{uri:"file:///w/src/main.rs"},position:{line:0,character:0},newName:"value"});
    form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
    expect(view.state.doc.toString()).toBe("value + value");
    expect(view.dom.querySelector(".sp-rename-prompt")).toBeNull();
  } finally {view.destroy();}
});

it("cancels the inline rename and discards a late server response",async()=>{
  const {host}=fakeHost(); vi.mocked(host.start).mockResolvedValue({renameProvider:true});
  let finish:(value:unknown)=>void;
  host.request=async<T,>(_root:string,_language:string,method:string)=>{
    if(method==="textDocument/rename")return new Promise<T>(resolve=>{finish= value=>resolve(value as T);});
    return null as T;
  };
  const view=editor(host,"x + x");
  try {
    await settle();
    view.contentDOM.dispatchEvent(new KeyboardEvent("keydown",{key:"F2",bubbles:true}));
    await vi.waitFor(()=>expect(view.dom.querySelector(".sp-rename-prompt")).not.toBeNull());
    const form=view.dom.querySelector<HTMLFormElement>(".sp-rename-prompt")!;
    const input=form.querySelector("input")!;input.value="y";input.dispatchEvent(new Event("input",{bubbles:true}));
    form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
    await vi.waitFor(()=>expect(finish).toBeTypeOf("function"));
    form.querySelector<HTMLButtonElement>("button[type=button]")!.click();
    finish!({changes:{"file:///w/src/main.rs":[{range:{start:{line:0,character:0},end:{line:0,character:1}},newText:"y"}]}});
    await settle();
    expect(view.dom.querySelector(".sp-rename-prompt")).toBeNull();
    expect(view.state.doc.toString()).toBe("x + x");
  } finally{view.destroy();}
});

it("Ctrl+R, Ctrl+R opens the same rename prompt as F2", async () => {
  const {host}=fakeHost(); vi.mocked(host.start).mockResolvedValue({renameProvider:true});
  const view=editor(host,"count");
  try{
    await settle(); view.focus();
    for(let i=0;i<2;i++) view.contentDOM.dispatchEvent(new KeyboardEvent("keydown",{key:"r",ctrlKey:true,bubbles:true,cancelable:true}));
    await vi.waitFor(()=>expect(view.dom.querySelector(".sp-rename-prompt input")).not.toBeNull());
    expect(view.dom.querySelector<HTMLInputElement>(".sp-rename-prompt input")?.value).toBe("count");
  }finally{view.destroy();}
});

it("recomputes rename against exact temporary closed-file snapshots and keeps the open buffer unsaved",async()=>{
  const {host,calls}=fakeHost();vi.mocked(host.start).mockResolvedValue({renameProvider:true});
  const disk=new Map([["/w/closed.rs","count\r\n"],["/w/src/main.rs","original on disk"]]);
  const mixed:LspHost={...host,workspaceText:root=>{
    expect(root).toBe("/w");
    return {read:async path=>disk.get(path)!,replace:async files=>{
      for(const file of files)expect(disk.get(file.path)).toBe(file.expected);
      for(const file of files)disk.set(file.path,file.replacement);
    }};
  }};
  let requests=0;
  mixed.request=async<T,>(_root:string,_language:string,method:string)=>{
    if(method!=="textDocument/rename")return null as T;
    requests++;
    const change={range:{start:{line:0,character:0},end:{line:0,character:5}},newText:"amount"};
    return {documentChanges:[
      {textDocument:{uri:"file:///w/src/main.rs",version:1},edits:[change]},
      {textDocument:{uri:"file:///w/closed.rs",version:requests===1?null:1},edits:[change]},
    ]} as T;
  };
  const editorView=editor(mixed,"count");
  try{
    await settle();
    editorView.contentDOM.dispatchEvent(new KeyboardEvent("keydown",{key:"F2",bubbles:true}));
    await vi.waitFor(()=>expect(editorView.dom.querySelector(".sp-rename-prompt input")).not.toBeNull());
    const form=editorView.dom.querySelector<HTMLFormElement>(".sp-rename-prompt")!;
    const input=form.querySelector("input")!;
    input.value="amount";input.dispatchEvent(new Event("input",{bubbles:true}));
    form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
    await vi.waitFor(()=>expect(form.querySelector("button[type=submit]")?.textContent).toBe("Apply"));
    expect(requests).toBe(2);
    expect(calls.some(c=>c.startsWith("didOpen /w rust /w/closed.rs 1"))).toBe(true);
    expect(calls.some(c=>c.startsWith("didClose /w rust /w/closed.rs"))).toBe(true);
    expect(disk.get("/w/closed.rs")).toBe("count\r\n");
    form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
    await vi.waitFor(()=>expect(editorView.state.doc.toString()).toBe("amount"));
    expect(disk.get("/w/closed.rs")).toBe("amount\r\n");
    expect(disk.get("/w/src/main.rs")).toBe("original on disk");
  }finally{editorView.destroy();}
});

it("queues an ordinary editor open until a temporary rename snapshot has closed",async()=>{
  const {host,calls}=fakeHost();
  const session=lspSession(host,"/overlay","rust");
  let finish!:()=>void;
  const overlay=session.withTemporaryDocuments([{path:"/overlay/file.rs",text:"snapshot"}],
    ()=>new Promise<void>(resolve=>{finish=resolve;}),()=>true);
  await vi.waitFor(()=>expect(finish).toBeTypeOf("function"));
  const actual=session.didOpen("/overlay/file.rs",2,"user text");
  await settle();
  expect(calls.filter(c=>c.startsWith("didOpen"))).toHaveLength(1);
  finish();
  await overlay;await actual;
  const close=calls.findIndex(c=>c.startsWith("didClose"));
  const open=calls.findIndex(c=>c.startsWith("didOpen /overlay rust /overlay/file.rs 2"));
  expect(close).toBeGreaterThan(-1);
  expect(open).toBeGreaterThan(close);
});

it("drains a previously admitted editor close before opening a temporary protocol document",async()=>{
  const {host}=fakeHost();
  const session=lspSession(host,"/overlay-close","rust"),path="/overlay-close/file.rs";
  const server=new Map<string,string>();
  const events:string[]=[];
  let finishClose!:()=>void,started=false;
  host.didOpen=async(_root,_language,file,_version,text)=>{events.push("open:"+text);server.set(file,text);};
  host.didClose=async(_root,_language,file)=>{
    if(!started){started=true;await new Promise<void>(resolve=>{finishClose=resolve;});}
    events.push("close");server.delete(file);
  };
  await session.didOpen(path,1,"editor");
  const close=session.didClose(path,1);
  await vi.waitFor(()=>expect(started).toBe(true));
  const overlay=session.withTemporaryDocuments([{path,text:"snapshot"}],async()=>{
    events.push("format:"+server.get(path));
    expect(server.get(path)).toBe("snapshot");
  },()=>true);
  await settle();
  const before=events.slice();
  finishClose();
  await Promise.all([close,overlay]);
  expect(before).toEqual(["open:editor"]);
  expect(events).toEqual(["open:editor","close","open:snapshot","format:snapshot","close"]);
});

it("does not replace or close a protocol document still owned by an editor",async()=>{
  const {host,calls}=fakeHost();
  const session=lspSession(host,"/overlay-owned","rust"),path="/overlay-owned/file.rs";
  await session.didOpen(path,1,"editor");
  const work=vi.fn(async()=>{});
  await expect(session.withTemporaryDocuments([{path,text:"disk"}],work,()=>true)).rejects.toThrow("Source changed");
  expect(work).not.toHaveBeenCalled();
  expect(calls.filter(call=>call.startsWith("didOpen"))).toHaveLength(1);
  expect(calls.filter(call=>call.startsWith("didClose"))).toHaveLength(0);
  expect(session.documentVersion(path)).toBe(1);
  // The rejected transaction must not strand later edits behind its gate.
  await session.didChange(path,2,"new text");
  expect(session.documentVersion(path)).toBe(2);
});

it("preserves admission order between an overlay, live editor, and another overlay",async()=>{
  const {host,calls}=fakeHost();
  const root="/overlay-order",session=lspSession(host,root,"rust");
  let finish!:()=>void;
  const first=session.withTemporaryDocuments([{path:root+"/first.rs",text:"first"}],()=>new Promise<void>(resolve=>{finish=resolve;}),()=>true);
  await vi.waitFor(()=>expect(finish).toBeTypeOf("function"));
  const live=session.didOpen(root+"/live.rs",2,"live");
  const second=session.withTemporaryDocuments([{path:root+"/second.rs",text:"second"}],async()=>{},()=>true);
  const later=session.didOpen(root+"/later.rs",2,"later");
  finish();
  await Promise.all([first,live,second,later]);
  expect(calls.filter(call=>call.startsWith("didOpen")||call.startsWith("didClose"))).toEqual([
    `didOpen ${root} rust ${root}/first.rs 1 first`, `didClose ${root} rust ${root}/first.rs`,
    `didOpen ${root} rust ${root}/live.rs 2 live`,
    `didOpen ${root} rust ${root}/second.rs 1 second`, `didClose ${root} rust ${root}/second.rs`,
    `didOpen ${root} rust ${root}/later.rs 2 later`,
  ]);
});

it("does not close a replacement session's editor when an old overlay completes late",async()=>{
  const {host,calls}=fakeHost();
  const root="/overlay-restart",path=root+"/file.rs",session=lspSession(host,root,"rust");
  let finish!:()=>void;
  const overlay=session.withTemporaryDocuments([{path,text:"snapshot"}],()=>new Promise<void>(resolve=>{finish=resolve;}),()=>true);
  const rejected=expect(overlay).rejects.toThrow("Source changed");
  await vi.waitFor(()=>expect(finish).toBeTypeOf("function"));
  await session.stop();
  const replacement=lspSession(host,root,"rust");
  await replacement.didOpen(path,1,"new editor");
  finish();
  await rejected;
  expect(calls.filter(call=>call.startsWith("didClose"))).toHaveLength(0);
  expect(replacement.documentVersion(path)).toBe(1);
});

describe("workspace file operations",()=>{
  it("prepares edits only from matching sessions and notifies only after committing the move",async()=>{
    const root="/refactor-test", path=root+"/lib.rs";
    const fileMove={from:root+"/old.rs",to:root+"/new.rs",kind:"file" as const};
    const proposed={documentChanges:[{textDocument:{uri:uriFromPath(path),version:1 as number|null},edits:[
      {range:{start:{line:0,character:8},end:{line:0,character:11}},newText:"new"},
    ]}]};
    const fake=fakeHost({"workspace/willRenameFiles":proposed});
    const filters=[{scheme:"file",pattern:{glob:"**/*.rs",matches:"file"}}];
    fake.host.start=vi.fn(async()=>({workspace:{fileOperations:{willRename:{filters},didRename:{filters}}}}));
    const session=lspSession(fake.host,root,"test-language");
    const parent=document.body.appendChild(document.createElement("div"));
    const view=new EditorView({parent,state:EditorState.create({doc:"pub mod old;",extensions:lspExtension(session,path)})});
    try{
      await settle();
      const {prepareSessionFileRename}=await import("./lspExtension");
      const {applyRenamePlan}=await import("./renameApply");
      const plan=await prepareSessionFileRename(root,fileMove);
      expect(plan.edits).toHaveLength(1);
      expect(view.state.doc.toString()).toBe("pub mod old;");
      expect(fake.calls).toContain("request workspace/willRenameFiles");
      expect(fake.host.notify).not.toHaveBeenCalled();
      await applyRenamePlan(plan.edits,plan.current,async()=>{
        expect(view.state.doc.toString()).toBe("pub mod new;");
        expect(fake.host.notify).not.toHaveBeenCalled();
      });
      await plan.notifyRenamed();
      expect(fake.host.notify).toHaveBeenCalledWith(root,"test-language","workspace/didRenameFiles",{
        files:[{oldUri:uriFromPath(fileMove.from),newUri:uriFromPath(fileMove.to)}],
      });
      // Move preview is a dock request, not a filesystem operation until Apply.
      const {renameProjectEntry}=await import("./projectFileRename");
      const dock=await import("./renameDockStore");
      const unregister=dock.registerRenameDock();
      try{
        view.dispatch({changes:{from:8,to:11,insert:"old"}});
        // New LSP version after the unsaved edit.
        proposed.documentChanges[0].textDocument.version=null;
        const perform=vi.fn(async()=>{});
        const cancelled=renameProjectEntry(root,fileMove,perform);
        await vi.waitFor(()=>expect(dock.getDockRename().edits).toHaveLength(1));
        expect(perform).not.toHaveBeenCalled();
        expect(dock.getDockRename().name).toBe("new.rs");
        dock.cancelDockRename();
        expect(await cancelled).toBe(false);
        expect(view.state.doc.toString()).toBe("pub mod old;");
        const applied=renameProjectEntry(root,fileMove,perform);
        await vi.waitFor(()=>expect(dock.getDockRename().edits).toHaveLength(1));
        expect(await dock.applyDockRename()).toBe(true);
        expect(await applied).toBe(true);
        expect(perform).toHaveBeenCalledOnce();
        expect(view.state.doc.toString()).toBe("pub mod new;");
      }finally{unregister();}

    }finally{view.destroy();parent.remove();}
  });
});


it("reports server messages and progress once per active workspace, even while Output is closed", async () => {
  const { host, notify } = fakeHost();
  const session = lspSession(host, "/progress", "example");
  await session.start();
  clearOutputBuffer(events.ideOutput);
  const send = (method: string, params: unknown, root = "/progress") => notify({ root, language: "example", method, params });
  send("window/logMessage", { type: 1, message: "Workspace load failed" });
  send("window/showMessage", { type: 2, message: "Configuration missing" });
  send("window/logMessage", { type: 1, message: "Unrelated" }, "/other");
  send("$/progress", { token: "index", value: {kind: "begin", title: "Indexing", message: "Packages"} });
  send("$/progress", { token: "index", value: {kind: "begin", title: "Indexing"} });
  send("$/progress", { token: "index", value: {kind: "report", percentage: 50} });
  send("$/progress", { token: "index", value: {kind: "end", message: "Ready"} });
  send("$/progress", { token: "index", value: {kind: "end"} });
  send("$/progress", null);
  expect(getOutputBuffer(events.ideOutput)).toEqual([
    "[LSP example] Workspace load failed", "[LSP example] Configuration missing",
    "[LSP example] Indexing: Packages", "[LSP example] Indexing: Ready",
  ]);
  await session.stop();
  send("window/logMessage", { message: "Late event" });
  expect(getOutputBuffer(events.ideOutput)).toHaveLength(4);
  clearOutputBuffer(events.ideOutput);
});

it("navigates to a server-provided type and shows all implementations without jumping to an arbitrary one", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ definitionProvider: true, typeDefinitionProvider: true, implementationProvider: true });
  const range = (line: number, character: number) => ({ start: { line, character }, end: { line, character: character + 6 } });
  const type = { targetUri: "file:///other/type.rs", targetRange: range(1, 0), targetSelectionRange: range(1, 3) };
  const implementations = [
    { uri: "file:///w/src/main.rs", range: range(0, 0) },
    { uri: "file:///other/impl.rs", range: range(4, 2) },
    { uri: "file:///other/impl.rs", range: range(4, 2) },
  ];
  const methods: string[] = [];
  host.request = async <T,>(_root: string, _language: string, method: string) => {
    methods.push(method);
    return (method === "textDocument/typeDefinition" ? [type] : method === "textDocument/implementation" ? implementations : null) as T;
  };
  const { goToTypeDefinition, goToImplementation, canGoToImplementation } = await import("./languageIntelligence");
  const { getFindResults, clearFindResults } = await import("../search/findStore");
  const view = editor(host, "Reader");
  const opened: FileOpenRequest[] = [];
  const stop = onOpenFileRequest(request => opened.push(request));
  try {
    await vi.waitFor(() => expect(canGoToImplementation(view)).toBe(true));
    expect(goToTypeDefinition(view, 2)).toBe(true);
    await vi.waitFor(() => expect(opened).toEqual([{ path: "/other/type.rs", line: 2, column: 4 }]));
    expect(goToImplementation(view, 2)).toBe(true);
    await vi.waitFor(() => expect(getFindResults().references?.count).toBe(2));
    expect(getFindResults().references?.kind).toBe("locations");
    expect(getFindResults().files.find(f => f.path === "/w/src/main.rs")?.hits[0]).toMatchObject({ line: 1, column: 1, text: "Reader", ranges: [[0, 6]] });
    expect(getFindResults().files.find(f => f.path === "/other/impl.rs")?.hits[0]).toMatchObject({ line: 5, column: 3 });
    expect(opened).toHaveLength(1);
    expect(methods).toContain("textDocument/typeDefinition");
    expect(methods).toContain("textDocument/implementation");
  } finally { stop(); clearFindResults(); view.destroy(); }
});

it("does not request unadvertised navigation capabilities", async () => {
  const { host, calls } = fakeHost();
  const view = editor(host, "Reader");
  const { canGoToTypeDefinition, canGoToImplementation, goToTypeDefinition, goToImplementation } = await import("./languageIntelligence");
  try {
    await vi.waitFor(() => expect(calls.some(call => call.startsWith("didOpen"))).toBe(true));
    expect(canGoToTypeDefinition(view)).toBe(false);
    expect(canGoToImplementation(view)).toBe(false);
    expect(goToTypeDefinition(view)).toBe(false);
    expect(goToImplementation(view)).toBe(false);
    expect(calls).not.toContain("request textDocument/typeDefinition");
    expect(calls).not.toContain("request textDocument/implementation");
  } finally { view.destroy(); }
});

it("retains resolved CodeLens and inlay pages when scrolling away and back in the same revision", async () => {
  const { host } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ codeLensProvider: { resolveProvider: true }, inlayHintProvider: true });
  const lens = (line: number) => ({ range: { start: {line,character:0}, end: {line,character:1} }, data: line });
  const requests: string[] = [];
  let finish!: (value: unknown) => void;
  host.request = async <T,>(_root: string, _language: string, method: string, params: unknown): Promise<T> => {
    if (method === "textDocument/codeLens") { requests.push("list"); return [lens(0),lens(160)] as T; }
    if (method === "codeLens/resolve") {
      const item = params as ReturnType<typeof lens>;
      requests.push("resolve:" + item.data);
      if (item.data === 0 && !finish) return await new Promise<T>(resolve => { finish = value => resolve(value as T); });
      return { ...item, command: { title: "References", command: "substrate.findReferences", arguments: [2] } } as T;
    }
    if (method === "textDocument/inlayHint") {
      const {range} = params as {range:{start:{line:number};end:{line:number}}};
      const line = range.start.line;
      requests.push("hint:" + line);
      return [{position:{line,character:1},label:"hint " + line}] as T;
    }
    return null as T;
  };
  const view = editor(host, Array.from({length: 300}, () => "x").join("\n"));
  const { codeLensRows } = await import("./codeLens");
  const { inlayHints } = await import("./inlayHints");
  let visibleLine = 1;
  const ranges = vi.spyOn(view, "visibleRanges", "get").mockImplementation(() => {
    const line = view.state.doc.line(visibleLine);
    return [{from:line.from,to:line.to}];
  });
  const viewport = vi.spyOn(ViewUpdate.prototype, "viewportChanged", "get").mockReturnValue(true);
  const pulse = StateEffect.define<void>();
  const scroll = (line: number) => { visibleLine = line; view.dispatch({effects:pulse.of(undefined)}); };
  try {
    await vi.waitFor(() => expect(requests).toContain("resolve:0"));
    await vi.waitFor(() => expect(view.state.field(inlayHints).size).toBe(1));
    scroll(161); // while the first CodeLens resolve is in flight
    finish({ ...lens(0), command:{title:"References",command:"substrate.findReferences",arguments:[1]} });
    await vi.waitFor(() => expect(view.state.field(codeLensRows).size).toBe(2));
    await vi.waitFor(() => expect(view.state.field(inlayHints).size).toBe(2));
    expect(requests.filter(x => x === "list")).toHaveLength(1);
    expect(requests.filter(x => x === "resolve:0")).toHaveLength(1);
    expect(requests.filter(x => x === "resolve:160")).toHaveLength(1);
    expect(requests.filter(x => x === "hint:0")).toHaveLength(1);
    expect(requests.filter(x => x === "hint:128")).toHaveLength(1);
    const before = [...requests];
    const lenses = view.state.field(codeLensRows), hints = view.state.field(inlayHints);
    scroll(1);
    await new Promise(resolve => setTimeout(resolve, 220));
    expect(requests).toEqual(before);
    expect(view.state.field(codeLensRows)).toBe(lenses);
    expect(view.state.field(inlayHints)).toBe(hints);
    view.dispatch({ changes:{from:0,to:1,insert:"y"} });
    expect(view.state.field(codeLensRows).size).toBe(2);
    expect(view.state.field(inlayHints).size).toBe(2);
    await vi.waitFor(() => expect(requests.filter(x=>x==="list")).toHaveLength(2));
    await vi.waitFor(() => expect(requests.filter(x=>x==="hint:0")).toHaveLength(2));
  } finally { viewport.mockRestore(); ranges.mockRestore(); view.destroy(); }
});

it("keeps mapped semantic paint but not stale analyzer metadata during an edit and refresh", async () => {
  const { languageSymbols, showLanguageSymbols, invalidateLanguageSymbols, resolvedSymbolAt } = await import("./languageSymbols");
  const view = new EditorView({state:EditorState.create({doc:"Foo Bar Baz",extensions:languageSymbols})});
  const positions = () => {
    const result: [number,number][]=[];
    view.state.field(languageSymbols).marks.between(0,view.state.doc.length,(from,to)=>{result.push([from,to]);});
    return result;
  };
  try {
    showLanguageSymbols(view, "Foo Bar Baz", [{from:0,to:3,kind:"type"},{from:4,to:7,kind:"variable"},{from:8,to:11,kind:"method"}]);
    expect(resolvedSymbolAt(view.state,5)?.kind).toBe("variable");
    view.dispatch({changes:{from:1,to:2,insert:"oo"}});
    expect(positions()).toEqual([[5,8],[9,12]]);
    expect(resolvedSymbolAt(view.state,6)).toBeUndefined();
    view.dispatch({changes:{from:8,insert:"!"}}); // adjacent to Bar; drop its paint
    expect(positions()).toEqual([[10,13]]);
    const text = view.state.doc.toString();
    showLanguageSymbols(view,text,[{from:10,to:13,kind:"method"}]);
    expect(resolvedSymbolAt(view.state,11)?.kind).toBe("method");
    invalidateLanguageSymbols(view);
    expect(positions()).toEqual([[10,13]]);
    expect(resolvedSymbolAt(view.state,11)).toBeUndefined();
    showLanguageSymbols(view,text,[]);
    expect(positions()).toEqual([]);
  } finally { view.destroy(); }
});

it("rejects diagnostics from dirty and previously closed document revisions", async () => {
  const { host } = fakeHost();
  const session = lspSession(host, "/w", "rust");
  const path = "/w/src/diagnostics.rs";
  const first=session.nextDocumentVersion(path);
  await session.didOpen(path,first,"broken");
  expect(session.acceptsDiagnostics(path,first)).toBe(true);
  session.invalidateDiagnostics(path,first+1);
  expect(session.acceptsDiagnostics(path,first)).toBe(false);
  expect(session.acceptsDiagnostics(path)).toBe(false);
  const second=session.nextDocumentVersion(path);
  await session.didChange(path,second,"fixed");
  expect(session.acceptsDiagnostics(path,first)).toBe(false);
  expect(session.acceptsDiagnostics(path,second)).toBe(true);
  const reopened=session.nextDocumentVersion(path);
  await session.didOpen(path,reopened,"new tab");
  await session.didClose(path,second); // old view completes its close after reopening
  expect(session.documentVersion(path)).toBe(reopened);
  expect(host.didClose).toHaveBeenCalledTimes(1); // replacement closed the old protocol document
  expect(session.acceptsDiagnostics(path,second)).toBe(false);
  await session.didClose(path,reopened);
  expect(session.acceptsDiagnostics(path,reopened)).toBe(false);
});
it("flushes unsaved open text before project declaration search", async () => {
  const {host,calls}=fakeHost({"workspace/symbol":[]});
  vi.mocked(host.start).mockResolvedValue({workspaceSymbolProvider:true});
  const view=editor(host,"fn old_name() {}");
  try {
    await vi.waitFor(()=>expect(host.didOpen).toHaveBeenCalledTimes(1));
    view.dispatch({changes:{from:3,to:11,insert:"new_name"}});
    const {searchWorkspaceSymbols}=await import("./workspaceSymbols");
    const result=await searchWorkspaceSymbols("/w","new_name",[lspSession(host,"/w","rust")],new AbortController().signal);
    expect(result?.providers).toBe(1);
    const changed=calls.findIndex(x=>x.startsWith("didChange"));
    expect(changed).toBeGreaterThanOrEqual(0);
    expect(calls.indexOf("request workspace/symbol")).toBeGreaterThan(changed);
    expect(host.didChange).toHaveBeenCalledWith("/w","rust","/w/src/main.rs",2,"fn new_name() {}");
  } finally {view.destroy();}
});

it("automatically repeats references at the mapped original token without reopening the panel", async () => {
  const { findReferences, languageIntelligence } = await import("./languageIntelligence");
  const { getFindResults, markFindResultsStale, refreshFindResults, clearFindResults } = await import("../search/findStore");
  const reference=vi.fn(async ({offset}:{offset:number})=>({root:"/w",hits:[{path:"/w/a.rs",line:1,column:offset+1,text:"target",ranges:[[0,6]] as [number,number][] }]}));
  const parent=document.body.appendChild(document.createElement("div"));
  const view=new EditorView({parent,state:EditorState.create({doc:"fn target() {}",extensions:languageIntelligence({references:reference})})});
  try {
    expect(findReferences(view,5)).toBe(true);
    await vi.waitFor(()=>expect(getFindResults().running).toBe(false));
    const panelId=getFindResults().references?.id;
    view.dispatch({changes:{from:0,insert:"// note\n"},selection:{anchor:0}});
    markFindResultsStale();
    expect(refreshFindResults("/w",[])).toBe(true);
    await vi.waitFor(()=>expect(getFindResults().running).toBe(false));
    expect(reference).toHaveBeenLastCalledWith(expect.objectContaining({offset:13}));
    expect(getFindResults().references?.id).toBe(panelId);
    expect(getFindResults().stale).toBe(false);
    view.dispatch({changes:{from:11,to:17,insert:"other"}});
    markFindResultsStale();
    expect(refreshFindResults("/w",[])).toBe(false);
    expect(getFindResults().stale).toBe(true);
  } finally {clearFindResults();view.destroy();parent.remove();}
});

it("retains declaration slots during edits, list requests and partial CodeLens resolutions", async () => {
  const { host, notify } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ referencesProvider: true, codeLensProvider: { resolveProvider: true }, executeCommandProvider: { commands: ["run"] } });
  const count = (line: number, character: number, n: number) => ({
    range: { start: {line, character}, end: {line, character: character + 1} },
    command: { title: `References: ${n}`, command: "substrate.findReferences", arguments: [n] },
  });
  const unresolved = (line: number, character: number, data: number) => ({ range: count(line, character, 0).range, data });
  const lists: ((value: unknown) => void)[] = [], resolutions = new Map<number, (value: unknown) => void>();
  const actions: string[] = [];
  let requested = 0;
  host.request = async <T,>(_root: string, _language: string, method: string, params: unknown) => {
    if (method === "textDocument/codeLens") {
      if (++requested === 1) return [count(0,3,1),count(0,5,8),count(1,3,2)] as T;
      return new Promise<T>(resolve => lists.push(value => resolve(value as T)));
    }
    if (method === "codeLens/resolve") return new Promise<T>(resolve => resolutions.set((params as {data:number}).data, value => resolve(value as T)));
    if (method === "textDocument/references" || method === "workspace/executeCommand") actions.push(method);
    return null as T;
  };
  const view = editor(host, "fn A(x) {}\nfn B() {}");
  const { codeLensRows } = await import("./codeLens");
  const links = () => [...view.dom.querySelectorAll<HTMLButtonElement>(".cm-lsp-code-lens-link")];
  try {
    await vi.waitFor(() => expect(links().map(link => link.textContent)).toEqual(["References: 1","References: 8","References: 2"]));
    const old = links()[0];
    view.dispatch({changes:{from:0,insert:"// shifted\n"}});
    const starts: number[] = [];
    view.state.field(codeLensRows).between(0,view.state.doc.length,from=>{starts.push(from);});
    expect(starts).toEqual([view.state.doc.line(2).from,view.state.doc.line(3).from]);
    expect(links().map(link => link.textContent)).toEqual(["References: …","References: …","References: …"]);
    expect(links().every(link=>link.disabled && link.getAttribute("aria-busy")==="true")).toBe(true);
    old.click(); links()[0].click();
    expect(actions).toEqual([]);
    await vi.waitFor(()=>expect(lists).toHaveLength(1));
    // The list removes B, resolves A's first lens immediately, and requires
    // a separate resolve for the second lens on the original declaration.
    lists[0]([count(1,3,5),unresolved(1,5,11)]);
    await vi.waitFor(()=>expect(resolutions.has(11)).toBe(true));
    expect(view.state.field(codeLensRows).size).toBe(1);
    expect(links().map(link=>link.textContent)).toEqual(["References: 5","References: …"]);
    expect(links()[1].disabled).toBe(true);
    notify({root:"/w",language:"rust",method:"workspace/codeLens/refresh",params:null});
    expect(links().map(link=>link.textContent)).toEqual(["References: …","References: …"]);
    expect(links().every(link=>link.disabled)).toBe(true);
    await vi.waitFor(()=>expect(lists).toHaveLength(2));
    lists[1]([count(1,3,7),unresolved(1,5,12)]);
    await vi.waitFor(()=>expect(resolutions.has(12)).toBe(true));
    resolutions.get(11)!(count(1,5,99)); // old reply cannot repaint this snapshot
    await settle();
    expect(links().map(link=>link.textContent)).toEqual(["References: 7","References: …"]);
    resolutions.get(12)!(count(1,5,13));
    await vi.waitFor(()=>expect(links().map(link=>link.textContent)).toEqual(["References: 7","References: 13"]));
    expect(links().every(link=>!link.disabled)).toBe(true);
  } finally { view.destroy(); }
});

it("replaces only the answered inlay page and keeps mapped pages pending across revisions", async () => {
  const { host, notify } = fakeHost();
  vi.mocked(host.start).mockResolvedValue({ inlayHintProvider: true });
  const pending: {line:number;finish:(value:unknown)=>void}[]=[];
  const counts=new Map<number,number>();
  host.request=async<T,>(_root:string,_language:string,method:string,params:unknown)=>{
    if(method!=="textDocument/inlayHint") return null as T;
    const {range}=params as {range:{start:{line:number}}}; const line=range.start.line;
    const n=(counts.get(line)??0)+1;counts.set(line,n);
    if(n===1) return [{ position:{line,character:1},label:`hint ${line}` }] as T;
    return new Promise<T>(resolve=>pending.push({line,finish:value=>resolve(value as T)}));
  };
  const view=editor(host,Array.from({length:300},()=>"word").join("\n"));
  const { inlayHints }=await import("./inlayHints");
  let visibleLine=1;
  const ranges=vi.spyOn(view,"visibleRanges","get").mockImplementation(()=>{const line=view.state.doc.line(visibleLine);return [{from:line.from,to:line.to}];});
  const viewport=vi.spyOn(ViewUpdate.prototype,"viewportChanged","get").mockReturnValue(true);
  const pulse=StateEffect.define<void>();
  const scroll=(line:number)=>{visibleLine=line;view.dispatch({effects:pulse.of(undefined)});};
  try {
    await vi.waitFor(()=>expect(view.state.field(inlayHints).size).toBe(1));
    scroll(161);
    await vi.waitFor(()=>expect(view.state.field(inlayHints).size).toBe(2));
    scroll(1);
    view.dispatch({changes:{from:0,insert:"// shifted\n"}});
    expect(view.state.field(inlayHints).size).toBe(2);
    await vi.waitFor(()=>expect(pending).toHaveLength(1));
    expect(pending[0].line).toBe(0);
    const positions:number[]=[];
    view.state.field(inlayHints).between(0,view.state.doc.length,from=>{positions.push(from);});
    expect(positions).toEqual([view.state.doc.line(2).from+1,view.state.doc.line(130).from+1]);
    pending[0].finish([]);
    await vi.waitFor(()=>expect(view.state.field(inlayHints).size).toBe(1));
    expect(view.state.field(inlayHints).iter().from).toBe(view.state.doc.line(130).from+1);
    scroll(161);
    await vi.waitFor(()=>expect(pending).toHaveLength(2));
    notify({root:"/w",language:"rust",method:"workspace/inlayHint/refresh",params:null});
    expect(view.state.field(inlayHints).size).toBe(1);
    await vi.waitFor(()=>expect(pending).toHaveLength(3));
    pending[1].finish([{position:{line:128,character:1},label:"stale"}]);
    await settle();
    expect(view.state.field(inlayHints).iter().from).toBe(view.state.doc.line(130).from+1);
    pending[2].finish([{position:{line:129,character:2},label:"fresh"}]);
    await vi.waitFor(()=>expect(view.state.field(inlayHints).iter().from).toBe(view.state.doc.line(130).from+2));
    expect(view.state.field(inlayHints).size).toBe(1);
  } finally { viewport.mockRestore(); ranges.mockRestore(); view.destroy(); }
});


it("does not leave orphaned pending rows for removed declarations or unresolvable fresh lenses", async () => {
  const { host }=fakeHost();
  vi.mocked(host.start).mockResolvedValue({ codeLensProvider:{resolveProvider:false} });
  let requests=0, finish!: (value:unknown)=>void;
  const lens=(line:number)=>({range:{start:{line,character:3},end:{line,character:4}},
    command:{title:"References",command:"substrate.findReferences",arguments:[1]}});
  host.request=async<T,>(_root:string,_language:string,method:string)=>{
    if(method!=="textDocument/codeLens")return null as T;
    if(++requests===1)return [lens(0),lens(1)] as T;
    return new Promise<T>(resolve=>{finish=value=>resolve(value as T);});
  };
  const view=editor(host,"fn A() {}\nfn B() {}");
  const { codeLensRows }=await import("./codeLens");
  try {
    await vi.waitFor(()=>expect(view.state.field(codeLensRows).size).toBe(2));
    view.dispatch({changes:{from:0,to:view.state.doc.line(2).from,insert:""}});
    expect(view.state.field(codeLensRows).size).toBe(1);
    expect(view.dom.querySelector(".cm-lsp-code-lens-link")?.textContent).toBe("References: …");
    await vi.waitFor(()=>expect(finish).toBeTypeOf("function"));
    finish([{range:lens(0).range}]);
    await vi.waitFor(()=>expect(view.state.field(codeLensRows).size).toBe(0));
  } finally { view.destroy(); }
});
