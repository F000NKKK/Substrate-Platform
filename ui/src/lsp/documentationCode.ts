import { highlightingFor, language } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import { highlightTree } from "@lezer/highlight";
import { documentationLink, documentationReferences } from "./documentationLinks";

/** Use the live editor's parser and theme, not a second language highlighter. */
export function documentationCode(text: string, state?: EditorState, hint?: string): HTMLElement {
  const code = document.createElement("code");
  const syntax = state?.facet(language);
  if (!state || !syntax || text.length > 16_384
      || (hint && hint !== "code" && hint.split(/[,\s]/, 1)[0].toLowerCase() !== syntax.name.toLowerCase())) {
    code.textContent = text;
    return code;
  }

  const tree = syntax.parser.parse(text);
  const references = state.facet(documentationReferences).flatMap((find) => find(tree, text))
    .filter(({ from, to }) => Number.isInteger(from) && Number.isInteger(to) && from >= 0 && from < to && to <= text.length)
    .sort((a, b) => a.from - b.from);
  const fragments: { from: number; to: number; classes: string }[] = [];
  let end = 0;
  highlightTree(tree, { style: (tags) => highlightingFor(state, tags) }, (from, to, classes) => {
    if (end < from) fragments.push({ from: end, to: from, classes: "" });
    fragments.push({ from, to, classes });
    end = to;
  });
  if (end < text.length) fragments.push({ from: end, to: text.length, classes: "" });

  let index = 0;
  function appendRange(parent: HTMLElement, from: number, to: number) {
    for (; index < fragments.length && fragments[index].from < to; index++) {
      const fragment = fragments[index];
      const piece = text.slice(Math.max(from, fragment.from), Math.min(to, fragment.to));
      if (piece) {
        if (fragment.classes) {
          const span = parent.appendChild(document.createElement("span"));
          span.className = fragment.classes;
          span.textContent = piece;
        } else parent.appendChild(document.createTextNode(piece));
      }
      if (fragment.to > to) break;
    }
  }

  let from = 0;
  for (const reference of references) {
    if (reference.from < from) continue;
    const link = documentationLink(reference.url, reference.title);
    if (!link) continue;
    appendRange(code, from, reference.from);
    code.appendChild(link);
    appendRange(link, reference.from, reference.to);
    from = reference.to;
  }
  appendRange(code, from, text.length);
  return code;
}
