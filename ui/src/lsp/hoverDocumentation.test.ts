import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { rust } from "@codemirror/lang-rust";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { languageSymbols, showLanguageSymbols } from "./languageSymbols";
import { tags } from "@lezer/highlight";
import { expect, it, vi } from "vitest";
import { openLink } from "../infra/host/openLink";
import { documentationReferences } from "./documentationLinks";

vi.mock("../infra/host/openLink", () => ({ openLink: vi.fn(async () => {}) }));

import { hoverDocumentation } from "./hoverDocumentation";
import { completionDocumentation } from "./completionDocumentation";
import { documentationLanguageAliases, inlineDocumentationContexts } from "./documentationCode";

it("renders Markdown signatures and emphasis from Rust documentation", () => {
  const content = hoverDocumentation([
    { language: "rust", value: "fn increment(value: u32) -> u32" },
    { kind: "markdown", value: "Adds **one** to `value`." },
    { kind: "plaintext", value: "**literal**" },
  ]);
  expect(content.querySelector("pre code")?.textContent).toBe("fn increment(value: u32) -> u32");
  expect(content.querySelector("p strong")?.textContent).toBe("one");
  expect(content.querySelector("p code")?.textContent).toBe("value");
  expect(content.lastElementChild?.textContent).toBe("**literal**");
});

it("opens explicit HTTP links on click but blocks other schemes, raw HTML and remote resources", () => {
  const content = hoverDocumentation({ kind: "markdown", value:
    '<img src="https://invalid.test/x" onerror="boom()">\n\n'
    + '[reference](https://example.test/guide) [local](file:///tmp/work) [bad](javascript:alert%281%29) '
    + '[relative](guide.html) ![image](https://invalid.test/image)',
  });
  const links = content.querySelectorAll("a");
  expect(links).toHaveLength(1);
  expect(links[0].href).toBe("https://example.test/guide");
  expect(content.querySelector("img, script, [onerror]")).toBeNull();
  expect(openLink).not.toHaveBeenCalled();
  links[0].click();
  expect(openLink).toHaveBeenCalledExactlyOnceWith("https://example.test/guide");
});

it("uses the current editor theme for fenced samples and folds only nonempty examples", () => {
  const state = EditorState.create({ extensions: [
    rust(), syntaxHighlighting(HighlightStyle.define([{ tag: tags.keyword, class: "current-keyword" }])),
  ] });
  const content = hoverDocumentation({ kind: "markdown", value:
    "Intro\n\n## Examples\n\n```rust,ignore\nfn f() {}\n```\n\n## Empty",
  }, state);
  const details = content.querySelector("details");
  expect(details?.querySelector("summary")?.textContent).toBe("Examples");
  expect(details?.querySelector(".current-keyword")?.textContent).toBe("fn");
  expect(details?.querySelector("code")?.textContent?.trim()).toBe("fn f() {}");
  expect(content.textContent).not.toContain("Empty");
});

it("preserves code text and links only explicit ranges on a declaration", () => {
  const state = EditorState.create({ extensions: [
    rust(), documentationReferences.of(() => [
      { from: 0, to: 12, url: "https://example.test/macro" },
      { from: 13, to: 14, url: "file:///tmp/not-opened" },
    ]),
  ] });
  const value = "macro_rules! example";
  const content = hoverDocumentation({ language: "rust", value }, state);
  expect(content.querySelector("pre code")?.textContent).toBe(value);
  expect(content.querySelectorAll("a")).toHaveLength(1);
  expect(content.querySelector("a")?.textContent).toBe("macro_rules!");
});

it("keeps all indentation and uses the editor's tab width without changing the source", () => {
  const state = EditorState.create({ extensions: [rust(), EditorState.tabSize.of(2)] });
  const snippet = "fn sample() {\n\tlet nested = \"value\";\n\t    nested;\n}\n";
  const pane = hoverDocumentation({ kind: "markdown", value: "```rust\n" + snippet + "```" }, state);
  const code = pane.querySelector("pre code") as HTMLElement;
  expect(code.textContent).toBe(snippet);
  expect(code.style.tabSize).toBe("2");
  expect([...code.querySelectorAll(".sp-doc-code-indent")].map((line) => line.textContent))
    .toEqual(["", "\t", "\t    ", ""]);
  expect([...code.querySelectorAll(".sp-doc-code-body")].map((line) => line.textContent))
    .toEqual(["fn sample() {", 'let nested = "value";', "nested;", "}"]);
});

it("colors a linked inline type as a type while preserving its authored destination", () => {
  const state = EditorState.create({ extensions: [
    rust(), syntaxHighlighting(HighlightStyle.define([{ tag: tags.typeName, class: "current-type" }])),
    inlineDocumentationContexts.of({ prefix: "type DocFragment = ", suffix: ";" }),
  ] });
  const doc = hoverDocumentation({
    kind: "markdown",
    value: "A [`&'static [u8; N]`](https://example.test/definition) followed by a backslash `\\`.",
  }, state);
  const inline = doc.querySelector("a code");
  expect(inline?.querySelector(".current-type")?.textContent).toBe("u8");
  expect(inline?.textContent).toBe("&'static [u8; N]");
  expect(doc.querySelector("a")?.href).toBe("https://example.test/definition");
  expect(doc.querySelectorAll("a")).toHaveLength(1);
  expect(doc.querySelector("p > code")?.textContent).toBe("\\");
});

it("accepts only fence aliases registered by the current language adapter", () => {
  const state = EditorState.create({ extensions: [
    rust(), documentationLanguageAliases.of("example-language"),
    syntaxHighlighting(HighlightStyle.define([{ tag: tags.keyword, class: "current-keyword" }])),
  ] });
  const doc = hoverDocumentation({
    kind: "markdown",
    value: "```example-language\nfn first() {}\n```\n\n```different-language\nfn second() {}\n```",
  }, state);
  const [ours, other] = doc.querySelectorAll("pre code");
  expect(ours.querySelector(".current-keyword")?.textContent).toBe("fn");
  expect(other.querySelector(".current-keyword")).toBeNull();
});


it("mirrors the resolved declaration symbol without coloring unrelated examples or duplicates", () => {
  const state = EditorState.create({ extensions: [rust()] });
  const doc = hoverDocumentation({
    kind: "markdown",
    value: "```rust\nexample::path\n```\n\n```rust\nfn read(value: i32) -> i32\n```\n\nUses `read`.\n\n```rust\nread(1);\n```",
  }, state, { spelling: "read", kind: "method" });
  expect(doc.querySelectorAll(".cm-language-symbol-method")).toHaveLength(1);
  expect(doc.querySelector(".cm-language-symbol-method")?.textContent).toBe("read");
  expect(doc.querySelector(".cm-language-symbol-method")?.closest("code")?.textContent).toBe("fn read(value: i32) -> i32\n");
  const duplicate = hoverDocumentation(
    { language: "rust", value: "fn read(read: i32) -> i32" },
    state, { spelling: "read", kind: "method" },
  );
  expect(duplicate.querySelector(".cm-language-symbol-method")).toBeNull();
});

it("uses the completion role in its heading but does not relabel an unrelated example", () => {
  const panel = completionDocumentation("Idle", undefined, {
    kind: "markdown", value: "```rust\nlet Idle = 0;\n```",
  }, EditorState.create({ extensions: [rust()] }), { spelling: "Idle", kind: "enum_variant" });
  expect(panel?.querySelector("header .cm-language-symbol-enum_variant")?.textContent).toBe("Idle");
  expect(panel?.querySelector("pre .cm-language-symbol-enum_variant")).toBeNull();
});

it("reuses parameter and type colors only for an exact local declaration", () => {
  const declaration = "fn read(value: Input) -> Output";
  const source = declaration + " { todo!() }";
  const view = new EditorView({ state: EditorState.create({ doc: source, extensions: [rust(), languageSymbols] }) });
  showLanguageSymbols(view, source, [
    { from: 3, to: 7, kind: "method" }, { from: 8, to: 13, kind: "parameter" },
    { from: 15, to: 20, kind: "type" }, { from: 25, to: 31, kind: "type" },
  ]);
  const symbol = { spelling: "read", kind: "method", source: { state: view.state, offset: 3 } } as const;
  const render = (value: string) => hoverDocumentation({ language: "rust", value }, view.state, symbol);
  try {
    expect(render(declaration).querySelector(".cm-language-symbol-parameter")?.textContent).toBe("value");
    expect([...render(declaration).querySelectorAll(".cm-language-symbol-type")].map((node) => node.textContent))
      .toEqual(["Input", "Output"]);
    expect(render(declaration.replace("Input", "Other")).querySelector(".cm-language-symbol-parameter")).toBeNull();
    expect(render(declaration.replace("Input", "Other")).querySelector(".cm-language-symbol-method")?.textContent).toBe("read");
  } finally { view.destroy(); }
});

it("colors a repeated method name from the exact semantic source, not its spelling", () => {
  const declaration = "fn read(read: Input) -> Output";
  const source = declaration + " { todo!() }";
  const view = new EditorView({ state: EditorState.create({ doc: source, extensions: [rust(), languageSymbols] }) });
  const caller = EditorState.create({ doc: "read(value)", extensions: [rust()] });
  try {
    showLanguageSymbols(view, source, [
      { from: 3, to: 7, kind: "method" }, { from: 8, to: 12, kind: "parameter" },
      { from: 14, to: 19, kind: "type" }, { from: 24, to: 30, kind: "type" },
    ]);
    const panel = completionDocumentation("read", declaration, undefined, caller, { spelling: "read", kind: "method" }, [view.state]);
    const code = panel?.querySelector("pre code");
    expect(code?.querySelector(".cm-language-symbol-method")?.textContent).toBe("read");
    expect(code?.querySelector(".cm-language-symbol-parameter")?.textContent).toBe("read");
    expect([...code!.querySelectorAll(".cm-language-symbol-type")].map((node) => node.textContent)).toEqual(["Input", "Output"]);
    const hover = hoverDocumentation({ language: "rust", value: declaration }, caller, {
      spelling: "read", kind: "method", source: { state: view.state, offset: 3 },
    });
    expect(hover.querySelector("pre .cm-language-symbol-parameter")?.textContent).toBe("read");
    // Editing a source immediately invalidates its semantic ranges.
    view.dispatch({ changes: { from: 14, to: 19, insert: "Other" } });
    const stale = completionDocumentation("read", declaration, undefined, caller, { spelling: "read", kind: "method" }, [view.state]);
    expect(stale?.querySelector("pre .cm-language-symbol-parameter")).toBeNull();
    expect(stale?.querySelector("pre .cm-language-symbol-method")).toBeNull();
  } finally { view.destroy(); }
});

it("refuses conflicting semantic headers and uses the exact LSP label suffix for the callable", () => {
  const declaration = "fn read(read: Input) -> Output";
  const views = ["type", "enum"].map((kind) => {
    const view = new EditorView({ state: EditorState.create({ doc: declaration, extensions: [rust(), languageSymbols] }) });
    showLanguageSymbols(view, declaration, [
      { from: 3, to: 7, kind: "method" }, { from: 8, to: 12, kind: "parameter" },
      { from: 14, to: 19, kind: kind as "type" | "enum" }, { from: 24, to: 30, kind: "type" },
    ]);
    return view;
  });
  const caller = EditorState.create({ extensions: [rust()] });
  try {
    const panel = completionDocumentation("read", declaration, undefined, caller, {
      spelling: "read", kind: "method", labelSuffix: "(read: Input) -> Output",
    }, views.map((view) => view.state));
    expect(panel?.querySelector("pre .cm-language-symbol-method")?.textContent).toBe("read");
    expect(panel?.querySelector("pre .cm-language-symbol-parameter")).toBeNull();
    expect(panel?.querySelector("pre .cm-language-symbol-enum")).toBeNull();
    const same = completionDocumentation("read", declaration, undefined, caller, {
      spelling: "read", kind: "method", labelSuffix: "(read: Input) -> Output",
    }, [views[0].state, views[0].state]);
    expect(same?.querySelector("pre .cm-language-symbol-parameter")?.textContent).toBe("read");
  } finally { views.forEach((view) => view.destroy()); }
});
