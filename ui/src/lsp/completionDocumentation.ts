import type { EditorState } from "@codemirror/state";
import { documentationCode } from "./documentationCode";
import { kindClass } from "./languageSymbols";
import type { LspMarkup } from "./convert";
import { hoverDocumentation } from "./hoverDocumentation";
import { colorDocumentationSymbol, type DocumentationSymbol } from "./documentationSymbol";

/** A declaration and its documentation belong beside the selected result, not in every row. */
export function completionDocumentation(
  title: string, declaration: string | undefined, documentation: LspMarkup | undefined, state?: EditorState, symbol?: DocumentationSymbol, sources?: readonly EditorState[], deprecated = false,
): HTMLElement | null {
  if (!declaration && !documentation) return null;
  const panel = document.createElement("div");
  panel.className = "sp-completion-documentation";
  const header = panel.appendChild(document.createElement("header"));
  header.className = "sp-completion-heading" + (deprecated ? " cm-language-deprecated" : "");
  if (symbol) {
    const name = header.appendChild(document.createElement("span"));
    name.className = kindClass(symbol.kind);
    name.textContent = title;
  } else header.textContent = title;
  if (declaration && declaration !== title) {
    const pre = panel.appendChild(document.createElement("pre"));
    pre.className = "sp-completion-declaration";
    const code = pre.appendChild(documentationCode(declaration, state));
    colorDocumentationSymbol(code, symbol, sources);
  }
  if (documentation) panel.appendChild(hoverDocumentation(documentation, state));
  return panel;
}
