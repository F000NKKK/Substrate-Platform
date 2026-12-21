import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { rust } from "@codemirror/lang-rust";
import { expect, it } from "vitest";
import { toCompletions } from "./convert";
import { completionOptionClass, completionOptionDetail } from "./completionPresentation";
import { languageSymbols, showLanguageSymbols } from "./languageSymbols";

it("keeps the native completion label and classifies only explicit LSP roles", () => {
  const state = EditorState.create({ doc: "" });
  const { options } = toCompletions(state.doc, [
    { label: "Reader", kind: 7 }, { label: "Read", kind: 2 },
    { label: "field", kind: 5 }, { label: "instance", kind: 6 },
    { label: "Mode", kind: 13 }, { label: "Fast", kind: 20 },
    { label: "DEFAULT", kind: 21 }, { label: "unknown" },
  ], 0, 0);
  expect(options.map(completionOptionClass)).toEqual([
    "sp-completion-kind-type", "sp-completion-kind-method",
    "sp-completion-kind-property", "sp-completion-kind-variable",
    "sp-completion-kind-enum", "sp-completion-kind-enum_variant",
    "sp-completion-kind-constant", "",
  ]);
  expect(options.map((option) => option.label)).toEqual(["Reader", "Read", "field", "instance", "Mode", "Fast", "DEFAULT", "unknown"]);
  expect(completionOptionDetail(options[7], state)).toBeNull();
  expect(completionOptionClass({ label: "element", type: "type" })).toBe("sp-completion-kind-type");
  expect(completionOptionClass({ label: "attribute", type: "property" })).toBe("sp-completion-kind-property");
  expect(completionOptionClass({ label: "attribute", type: "decorator" })).toBe("sp-completion-kind-decorator");
  expect(completionOptionClass({ label: "render", type: "macro" })).toBe("sp-completion-kind-macro");
  expect(completionOptionClass({ label: "value", type: "constant" })).toBe("sp-completion-kind-constant");
});

it("colors only the detail's parameters and types using the actual declaration", () => {
  const declaration = "fn read(read: Input) -> Output";
  const source = new EditorView({ state: EditorState.create({ doc: declaration, extensions: [rust(), languageSymbols] }) });
  showLanguageSymbols(source, declaration, [
    { from: 3, to: 7, kind: "method" }, { from: 8, to: 12, kind: "parameter" },
    { from: 14, to: 19, kind: "type" }, { from: 24, to: 30, kind: "type" },
  ]);
  const state = EditorState.create({ doc: "re", extensions: [rust()] });
  try {
    const { options } = toCompletions(state.doc, [
      { label: "read", kind: 2, detail: declaration, labelDetails: { detail: "(read: Input) -> Output" } },
      { label: "read", kind: 2, detail: "fn read() -> Output", labelDetails: { detail: "() -> Output" } },
      { label: "readme", kind: 2, labelDetails: { detail: "arbitrary descriptive text" } },
    ], 0, 2, undefined, () => state, () => [source.state]);
    const row = completionOptionDetail(options[0], state) as HTMLElement;
    expect(row.textContent).toBe("(read: Input) -> Output");
    expect(row.querySelector(".cm-language-symbol-method")).toBeNull();
    expect(row.querySelector(".cm-language-symbol-parameter")?.textContent).toBe("read");
    expect([...row.querySelectorAll(".cm-language-symbol-type")].map((x) => x.textContent)).toEqual(["Input", "Output"]);
    expect((completionOptionDetail(options[1], state) as HTMLElement).querySelector(".cm-language-symbol-parameter")).toBeNull();
    expect(completionOptionDetail(options[2], state)).toBeNull();
    source.dispatch({ changes: { from: 14, to: 19, insert: "Other" } });
    expect((completionOptionDetail(options[0], state) as HTMLElement).querySelector(".cm-language-symbol-parameter")).toBeNull();
  } finally { source.destroy(); }
});


it("marks only server-deprecated completion rows and their information", () => {
  const state = EditorState.create({ doc: "" });
  const { options } = toCompletions(state.doc, [
    { label: "Old", kind: 2, tags: [1], detail: "fn Old()" },
    { label: "Old", kind: 2, tags: [99], detail: "fn Old(i32)" },
    { label: "Legacy", deprecated: true, detail: "Legacy API" },
  ], 0, 0);
  expect(options.map(completionOptionClass)).toEqual([
    "sp-completion-kind-method sp-completion-deprecated",
    "sp-completion-kind-method", "sp-completion-deprecated",
  ]);
  const [deprecated, normal, legacy] = options;
  for (const [option, expected] of [[deprecated, true], [normal, false], [legacy, true]] as const) {
    if (typeof option.info !== "function") throw new Error("Missing documentation");
    const panel = option.info(option) as HTMLElement;
    expect(!!panel.querySelector(".sp-completion-heading.cm-language-deprecated")).toBe(expected);
  }
});

it("uses separate generic and macro categories from both LSP representations", () => {
  const doc = EditorState.create({ doc: "" }).doc;
  const { options } = toCompletions(doc, [
    { label: "T", kind: 25 },
    { label: "example", kind: 3, detail: "macro_rules! example", filterText: "example" },
    { label: "example_fn", kind: 3, detail: "fn() -> i32" },
    { label: "Square", kind: 3, detail: "macro Square", data: { semanticTokenType: "macro" } },
    { label: "Box", kind: 7 },
    { label: "'data", kind: 25, data: { semanticTokenType: "lifetime" } },
    { label: "fake!", kind: 3, detail: "fn fake()" },
  ], 0, 0);
  expect(options.map(completionOptionClass)).toEqual([
    "sp-completion-kind-type_parameter", "sp-completion-kind-macro", "sp-completion-kind-method",
    "sp-completion-kind-macro", "sp-completion-kind-type", "sp-completion-kind-lifetime", "sp-completion-kind-method",
  ]);
  expect(options.map(option => option.type)).toEqual([
    "type_parameter", "macro", "function", "macro", "class", "lifetime", "function",
  ]);
});

it("makes explicit label completion independent of a variable or reference", () => {
  const { options } = toCompletions(EditorState.create({doc: ""}).doc, [
    {label:"finish",kind:6}, {label:"finish",kind:18,data:{semanticTokenType:"label"}},
  ],0,0);
  expect(options.map(completionOptionClass)).toEqual(["sp-completion-kind-variable","sp-completion-kind-label"]);
  expect(options[1].type).toBe("label");
});
