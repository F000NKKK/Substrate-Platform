import type { EditorState } from "@codemirror/state";
import { documentationCode } from "./documentationCode";
import type { LspMarkup } from "./convert";
import { hoverDocumentation } from "./hoverDocumentation";

/** A declaration and its documentation belong beside the selected result, not in every row. */
export function completionDocumentation(
  title: string, declaration: string | undefined, documentation: LspMarkup | undefined, state?: EditorState,
): HTMLElement | null {
  if (!declaration && !documentation) return null;
  const panel = document.createElement("div");
  panel.className = "sp-completion-documentation";
  const header = panel.appendChild(document.createElement("header"));
  header.className = "sp-completion-heading";
  header.textContent = title;
  if (declaration && declaration !== title) {
    const pre = panel.appendChild(document.createElement("pre"));
    pre.className = "sp-completion-declaration";
    pre.appendChild(documentationCode(declaration, state));
  }
  if (documentation) panel.appendChild(hoverDocumentation(documentation, state));
  return panel;
}
