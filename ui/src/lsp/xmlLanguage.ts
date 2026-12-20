import { CompletionContext, type Completion } from "@codemirror/autocomplete";
import { completeFromSchema, type AttrSpec, type ElementSpec } from "@codemirror/lang-xml";
import { syntaxTree } from "@codemirror/language";
import { hoverDocumentation } from "./hoverDocumentation";
import type { LanguageIntelligenceProvider } from "./languageIntelligence";

/** An XML vocabulary: allowed children, attributes, values, and their descriptions. */
export interface XmlSchema {
  elements: readonly ElementSpec[];
  attributes?: readonly AttrSpec[];
}

const standardAttributes: readonly AttrSpec[] = [
  { name: "xml:lang", global: true, completion: { info: "Declares the language of this element and its contents." } },
  { name: "xml:space", global: true, values: ["default", "preserve"], completion: { info: "Controls whether applications should preserve whitespace within this element." } },
];

const documentation = (completion?: Pick<Completion, "info">) => typeof completion?.info === "string" && completion.info
  ? { kind: "plaintext" as const, value: completion.info }
  : undefined;

/** Reads the vocabulary with the XML parser; popup, hover and Tab handling belong to the shared editor. */
export function xmlLanguageProvider(schema?: XmlSchema): LanguageIntelligenceProvider {
  const attributes = new Map(standardAttributes.map((attr) => [attr.name, attr]));
  for (const attr of schema?.attributes ?? []) attributes.set(attr.name, attr);
  const elements = new Map((schema?.elements ?? []).map((element) => [element.name, element]));
  const source = completeFromSchema([...elements.values()], [...attributes.values()]);
  return {
    triggers: ["<", "</", "=", '"', " "],
    async complete({ view, offset, explicit }) {
      const result = await source(new CompletionContext(view.state, offset, explicit, view));
      if (!result) return null;
      return { ...result, options: result.options.map((option) => {
        const contents = documentation(option);
        return contents ? { ...option, info: () => hoverDocumentation(contents, view.state) } : option;
      }) };
    },
    async hover({ view, offset }) {
      const { state } = view;
      const node = syntaxTree(state).resolveInner(offset, 1);
      const name = state.sliceDoc(node.from, node.to);
      let info: Pick<Completion, "info"> | undefined;
      if (node.name === "TagName") info = elements.get(name)?.completion;
      else if (node.name === "AttributeName") {
        const tag = node.parent?.parent?.getChild("TagName");
        const element = tag ? elements.get(state.sliceDoc(tag.from, tag.to)) : undefined;
        const spec = element?.attributes?.find((attr) => (typeof attr === "string" ? attr : attr.name) === name);
        const shared = attributes.get(name);
        info = typeof spec === "object" ? spec.completion : spec || shared?.global ? shared?.completion : undefined;
      }
      const contents = documentation(info);
      return contents ? { from: node.from, to: node.to, contents } : null;
    },
  };
}
