import { highlightingFor, language } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import { highlightTree } from "@lezer/highlight";
import { documentationLink, documentationReferences } from "./documentationLinks";

/** Use the live editor's parser and theme, not a second language highlighter. */
export function documentationCode(
  text: string, state?: EditorState, hint?: string, active?: { from: number; to: number },
): HTMLElement {
  const code = document.createElement("code");
  code.style.tabSize = String(state?.tabSize ?? 4);
  const syntax = state?.facet(language);
  const highlighting = state && syntax && text.length <= 16_384
    && (!hint || hint === "code" || hint.split(/[,\s]/, 1)[0].toLowerCase() === syntax.name.toLowerCase());
  const tree = highlighting ? syntax.parser.parse(text) : undefined;
  const valid = ({ from, to }: { from: number; to: number }) =>
    Number.isInteger(from) && Number.isInteger(to) && from >= 0 && from < to && to <= text.length;
  const ranges = tree && state
    ? state.facet(documentationReferences).flatMap((find) => find(tree, text)).flatMap((reference) => {
        if (!valid(reference) || (active && reference.from < active.to && reference.to > active.from)) return [];
        const link = documentationLink(reference.url, reference.title);
        return link ? [{ from: reference.from, to: reference.to, node: link as HTMLElement }] : [];
      })
    : [];
  if (active && valid(active)) {
    const mark = document.createElement("strong");
    mark.className = "sp-active-parameter";
    ranges.push({ ...active, node: mark });
  }
  ranges.sort((a, b) => a.from - b.from);
  const fragments: { from: number; to: number; classes: string }[] = [];
  let end = 0;
  if (tree && state) highlightTree(tree, { style: (tags) => highlightingFor(state, tags) }, (from, to, classes) => {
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
  for (const range of ranges) {
    if (range.from < from) continue;
    appendRange(code, from, range.from);
    code.appendChild(range.node);
    appendRange(range.node, range.from, range.to);
    from = range.to;
  }
  appendRange(code, from, text.length);
  return code;
}
