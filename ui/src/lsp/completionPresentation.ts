import type { Completion } from "@codemirror/autocomplete";
import type { EditorState } from "@codemirror/state";
import { documentationCode } from "./documentationCode";
import { colorDocumentationRanges, documentationRoles, type DocumentationSymbol } from "./documentationSymbol";
import { completionKindClass, type SymbolRole } from "./languageSymbols";

interface Presentation {
  symbol?: DocumentationSymbol;
  deprecated?: boolean;
  header?: string;
  sources?: () => readonly EditorState[];
}

// CodeMirror's Completion object is the identity of this result, including
// overloads with the same label. The rendering metadata never changes its edit.
const presentations = new WeakMap<Completion, Presentation>();

export function presentCompletion(completion: Completion, presentation: Presentation): Completion {
  presentations.set(completion, presentation);
  return completion;
}

// Other language providers (e.g. schema completion) already supply the
// standard CodeMirror icon category. Honor it; unknown categories stay neutral.
const explicitRoles = new Map<string, SymbolRole>([
  ["class", "type"], ["interface", "type"], ["type", "type"], ["type_parameter", "type_parameter"], ["function", "method"],
  ["method", "method"], ["property", "property"], ["variable", "variable"],
  ["constant", "constant"], ["enum", "enum"], ["enum_variant", "enum_variant"],
  ["parameter", "parameter"], ["lifetime", "lifetime"], ["label", "label"], ["decorator", "decorator"], ["macro", "macro"],
]);
export function completionOptionClass(completion: Completion): string {
  const data = presentations.get(completion);
  const role = data?.symbol?.kind ?? explicitRoles.get(completion.type ?? "");
  return [role && completionKindClass(role), data?.deprecated && "sp-completion-deprecated"].filter(Boolean).join(" ");
}

export function completionOptionDetail(completion: Completion, state: EditorState): Node | null {
  const data = presentations.get(completion);
  const detail = completion.detail;
  if (!data?.symbol || !detail?.trim() || detail.length > 512) return null;
  const header = data.header;
  // Syntax coloring is for code fragments, not arbitrary detail prose.
  const offset = header === detail ? 0
    : header?.endsWith(data.symbol.spelling + detail) ? header.length - detail.length
    : undefined;
  if (offset === undefined || !header) return null;
  const code = documentationCode(detail, state);
  const ranges = documentationRoles(header, data.symbol, data.sources?.() ?? [state]);
  colorDocumentationRanges(code, ranges
    .filter(({ from, to }) => from >= offset && to <= offset + detail.length)
    .map(({ from, to, kind, deprecated }) => ({ from: from - offset, to: to - offset, kind, ...(deprecated ? { deprecated: true } : {}) })));
  const span = document.createElement("span");
  span.className = "cm-completionDetail sp-completion-semantic-detail";
  span.append(code);
  return span;
}
