import { autocompletion, closeCompletion, CompletionContext, currentCompletions, startCompletion, type Completion } from "@codemirror/autocomplete";
import { xmlLanguage } from "@codemirror/lang-xml";
import { EditorState, Prec, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import { hoverDocumentation } from "./hoverDocumentation";
import { jsonLanguageProvider } from "./jsonLanguage";
import { languageCompletionSource, languageIntelligence } from "./languageIntelligence";
import { xmlLanguageProvider } from "./xmlLanguage";

function editor(input: string, extensions: Extension = []) {
  const offset = input.indexOf("|");
  const doc = input.replace("|", "");
  const parent = document.body.appendChild(document.createElement("div"));
  const view = new EditorView({ state: EditorState.create({ doc, selection: { anchor: offset }, extensions }), parent });
  return { view, offset, dispose: () => { view.destroy(); parent.remove(); } };
}

function info(item: Completion): HTMLElement {
  if (typeof item.info !== "function") throw new Error("Missing documentation");
  return item.info(item) as HTMLElement;
}

const jsonSchema = {
  uri: "https://example.invalid/info.json",
  fileMatch: ["settings.json"],
  schema: {
    type: "object" as const,
    properties: {
      mode: { type: "string" as const, enum: ["normal", "strict"], markdownDescription: "Selects **validation** mode." },
      report: { type: "object" as const, description: "Report options." },
      "${literal}": { const: "C:\\work}" },
    },
  },
};

it("uses the shared popup in JSON; Tab replaces the entire property, including the text after the caret", async () => {
  const provider = jsonLanguageProvider("/settings.json", [jsonSchema]);
  const { view, dispose } = editor('{"😀": 1, "mo|d": "strict"}', [languageIntelligence(provider), autocompletion({ interactionDelay: 0 })]);
  try {
    startCompletion(view);
    await vi.waitFor(() => expect(currentCompletions(view.state).some((item) => item.displayLabel === "mode")).toBe(true));
    const option = currentCompletions(view.state).find((item) => item.displayLabel === "mode")!;
    expect(info(option).querySelector("strong")?.textContent).toBe("validation");
    view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    expect(JSON.parse(view.state.doc.toString())).toEqual({ "😀": 1, mode: "strict" });
  } finally { dispose(); }
});

it("inserts JSON values as snippets without protocol placeholders or broken string escaping", async () => {
  const provider = jsonLanguageProvider("/settings.json", [jsonSchema]);
  const { view, offset, dispose } = editor("{|}");
  try {
    const source = languageCompletionSource(provider);
    const result = await source(new CompletionContext(view.state, offset, true, view));
    const option = result?.options.find((item) => item.displayLabel === "${literal}");
    if (!result || !option || typeof option.apply !== "function") throw new Error("Missing JSON suggestion");
    option.apply(view, option, result.from, offset);
    expect(JSON.parse(view.state.doc.toString())).toEqual({ "${literal}": "C:\\work}" });
  } finally { dispose(); }
});

it("gets JSON docs and enum values from the same configured schema", async () => {
  const provider = jsonLanguageProvider("/settings.json", [jsonSchema]);
  const { view, offset, dispose } = editor('{"mo|de": "strict"}');
  try {
    const hover = await provider.hover?.({ view, offset, text: view.state.doc.toString() });
    expect(hover && hoverDocumentation(hover.contents).querySelector("strong")?.textContent).toBe("validation");
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: '{"mode": ""}' } });
    const result = await languageCompletionSource(provider)(new CompletionContext(view.state, 10, true, view));
    expect(result?.options.map((item) => item.label)).toEqual(expect.arrayContaining(['"normal"', '"strict"']));
  } finally { dispose(); }
});

it("offers XML closing tags without a schema and contextual attributes and documentation with one", async () => {
  const provider = xmlLanguageProvider({ elements: [
    { name: "Screen", top: true, children: ["Panel"] },
    { name: "Panel", attributes: [{ name: "layout", values: ["grid", "flow"], completion: { info: "Panel layout." } }] },
  ] });
  const { view, offset, dispose } = editor("<Screen><Panel |/></Screen>", xmlLanguage);
  try {
    const source = languageCompletionSource(provider);
    const result = await source(new CompletionContext(view.state, offset, false, view));
    const option = result?.options.find((item) => item.label === "layout");
    expect(option && info(option).textContent).toBe("Panel layout.");
    view.dispatch({ changes: { from: offset, insert: 'layout="grid"' } });
    const hover = await provider.hover?.({ view, offset: offset + 2, text: view.state.doc.toString() });
    expect(hover?.contents).toEqual({ kind: "plaintext", value: "Panel layout." });
  } finally { dispose(); }
  const closing = editor("<root></|", xmlLanguage);
  try {
    const result = await languageCompletionSource(xmlLanguageProvider())(new CompletionContext(closing.view.state, closing.offset, false, closing.view));
    expect(result?.options.map((item) => item.label)).toContain("root>");
  } finally { closing.dispose(); }
});

it("prefers the configured analyzer and keeps XML closing tags when it is unavailable", async () => {
  const close = editor("<container></|", [
    xmlLanguage,
    languageIntelligence(xmlLanguageProvider()),
    Prec.high(languageIntelligence({
      complete: vi.fn().mockRejectedValueOnce(new Error("not installed")).mockResolvedValue({
        from: "<container></".length,
        options: [{ label: "server>" }],
      }),
    })),
    autocompletion({ interactionDelay: 0 }),
  ]);
  const labels = () => currentCompletions(close.view.state).map((item) => item.label);
  try {
    startCompletion(close.view);
    await vi.waitFor(() => expect(labels()).toEqual(["container>"]));
    closeCompletion(close.view);
    startCompletion(close.view);
    await vi.waitFor(() => expect(labels()).toEqual(["server>"]));
    close.view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    expect(close.view.state.doc.toString()).toBe("<container></server>");
  } finally { close.dispose(); }
});
