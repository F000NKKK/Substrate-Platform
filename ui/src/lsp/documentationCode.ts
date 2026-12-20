import { highlightingFor, language, type Language } from "@codemirror/language";
import { Facet, type EditorState } from "@codemirror/state";
import { highlightTree } from "@lezer/highlight";
import { documentationLink, documentationReferences } from "./documentationLinks";

/** Optional parser contexts supplied by the language adapter for inline fragments. */
export const inlineDocumentationContexts = Facet.define<{ prefix: string; suffix: string }>();
/** Fence names registered by the active editor's language adapter. */
export const documentationLanguageAliases = Facet.define<string>();

/** Links already authored around inline code keep their destination; the
 * fragment itself does not invent a definition or a nested link. */
export function inlineDocumentationCode(text: string, state?: EditorState): HTMLElement {
  return documentationCode(text, state, undefined, undefined, "inline");
}

type SyntaxTree = ReturnType<Language["parser"]["parse"]>;

function hasParseError(tree: SyntaxTree): boolean {
  let failed = false;
  tree.iterate({ enter(node) {
    if (node.type.isError) failed = true;
    return !failed;
  } });
  return failed;
}

function parseFragment(syntax: Language, state: EditorState, text: string, inline: boolean) {
  const ordinary = syntax.parser.parse(text);
  if (inline && hasParseError(ordinary)) {
    for (const { prefix, suffix } of state.facet(inlineDocumentationContexts)) {
      const wrapped = syntax.parser.parse(prefix + text + suffix);
      if (!hasParseError(wrapped)) return { tree: wrapped, offset: prefix.length };
    }
  }
  return { tree: ordinary, offset: 0 };
}

/** Preserve every source line's indentation when its content wraps. */
export function fencedDocumentationCode(text: string, state?: EditorState, hint?: string): HTMLElement {
  return documentationCode(text, state, hint, undefined, "wrapped");
}

/** Use the live editor's parser and theme, not a second language highlighter. */
export function documentationCode(
  text: string, state?: EditorState, hint?: string, active?: { from: number; to: number }, mode: "plain" | "wrapped" | "inline" = "plain",
): HTMLElement {
  const code = document.createElement("code");
  code.style.tabSize = String(state?.tabSize ?? 4);
  const syntax = state?.facet(language);
  const fence = hint?.split(/[,\s]/, 1)[0].toLowerCase();
  const highlighting = state && syntax && text.length <= 16_384
    && (!fence || fence === "code" || fence === syntax.name.toLowerCase().replace(/\s+/g, "-")
      || state.facet(documentationLanguageAliases).includes(fence));
  const parsed = highlighting && syntax && state ? parseFragment(syntax, state, text, mode === "inline") : undefined;
  const tree = parsed?.tree;
  const wrapLines = mode === "wrapped";
  const valid = ({ from, to }: { from: number; to: number }) =>
    Number.isInteger(from) && Number.isInteger(to) && from >= 0 && from < to && to <= text.length;
  const ranges = tree && state && mode !== "inline"
    ? state.facet(documentationReferences).flatMap((find) => find(tree, text)).flatMap((reference) => {
        if (!valid(reference) || (active && reference.from < active.to && reference.to > active.from)
            || (wrapLines && text.slice(reference.from, reference.to).includes("\n"))) return [];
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
  if (parsed && state) {
    const { tree, offset } = parsed;
    highlightTree(tree, { style: (tags) => highlightingFor(state, tags) }, (from, to, classes) => {
      const left = Math.max(0, from - offset);
      const right = Math.min(text.length, to - offset);
      if (left >= right) return;
      if (end < left) fragments.push({ from: end, to: left, classes: "" });
      fragments.push({ from: left, to: right, classes });
      end = right;
    }, offset, offset + text.length);
  }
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

  let rangeIndex = 0;
  function appendCode(parent: HTMLElement, start: number, end: number) {
    let from = start;
    for (; rangeIndex < ranges.length && ranges[rangeIndex].from < end; rangeIndex++) {
      const range = ranges[rangeIndex];
      if (range.from < from) continue;
      appendRange(parent, from, range.from);
      parent.appendChild(range.node);
      appendRange(range.node, range.from, range.to);
      from = range.to;
    }
    appendRange(parent, from, end);
  }

  if (!wrapLines) {
    appendCode(code, 0, text.length);
    return code;
  }

  code.classList.add("sp-doc-wrapped-code");
  let start = 0;
  for (const sourceLine of text.split("\n")) {
    if (start >= text.length) break;
    const end = start + sourceLine.length;
    const prefix = sourceLine.match(/^[ \t]*/)?.[0] ?? "";
    const middle = start + prefix.length;
    const line = code.appendChild(document.createElement("span"));
    line.className = "sp-doc-code-line";
    const indent = line.appendChild(document.createElement("span"));
    indent.className = "sp-doc-code-indent";
    appendRange(indent, start, middle);
    const body = line.appendChild(document.createElement("span"));
    body.className = "sp-doc-code-body";
    appendCode(body, middle, end);
    if (end < text.length) code.appendChild(document.createTextNode("\n"));
    start = end + 1;
  }
  // The layout adds visual line breaks but never puts them on the clipboard.
  code.addEventListener("copy", (event) => {
    const selection = code.ownerDocument.getSelection();
    if (!selection || selection.rangeCount !== 1 || selection.isCollapsed || !event.clipboardData) return;
    const range = selection.getRangeAt(0);
    if (!code.contains(range.startContainer) || !code.contains(range.endContainer)) return;
    event.clipboardData.setData("text/plain", range.cloneContents().textContent ?? "");
    event.preventDefault();
  });
  return code;
}
