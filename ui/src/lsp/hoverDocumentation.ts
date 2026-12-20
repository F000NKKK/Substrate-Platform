import type { EditorState } from "@codemirror/state";
import markdownIt from "markdown-it";
import type { LspMarkup } from "./convert";
import { documentationCode, fencedDocumentationCode, inlineDocumentationCode } from "./documentationCode";
import { documentationLink } from "./documentationLinks";
import { colorDocumentationSymbol, type DocumentationSymbol } from "./documentationSymbol";

const markdown = markdownIt({ html: false });
const safeTags = new Set("p strong em s pre code ul ol li blockquote h1 h2 h3 h4 h5 h6 hr br table thead tbody tr th td".split(" "));

/** Copy text and formatting from an inert template, never executable attributes. */
function appendMarkup(source: Node, target: Node, state?: EditorState) {
  for (const child of source.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) target.appendChild(document.createTextNode(child.textContent ?? ""));
    if (!(child instanceof Element)) continue;
    const tag = child.localName;
    if (tag === "pre" && child.firstElementChild?.localName === "code") {
      const code = child.firstElementChild;
      const hint = [...code.classList].find((name) => name.startsWith("language-"))?.slice(9);
      target.appendChild(document.createElement("pre")).appendChild(fencedDocumentationCode(code.textContent ?? "", state, hint));
    } else if (tag === "code") {
      target.appendChild(inlineDocumentationCode(child.textContent ?? "", state));
    } else {
      const node = tag === "a" ? documentationLink(child.getAttribute("href")) : safeTags.has(tag) ? document.createElement(tag) : undefined;
      appendMarkup(child, node ? target.appendChild(node) : target, state);
    }
  }
}

function headingLevel(node: Element): number {
  return /^h[1-6]$/.test(node.localName) ? Number(node.localName[1]) : 0;
}

/** Empty headings are omitted. Sections containing examples have an explicit disclosure. */
function arrangeSections(section: HTMLElement) {
  const children = [...section.children];
  for (let i = 0; i < children.length; i++) {
    const heading = children[i];
    const level = headingLevel(heading);
    if (!level) continue;
    let end = i + 1;
    while (end < children.length && (headingLevel(children[end]) > level || !headingLevel(children[end]))) end++;
    const content = children.slice(i + 1, end);
    if (!content.length) { heading.remove(); continue; }
    if (!content.some((element) => element.matches("pre") || element.querySelector("pre"))) continue;
    const details = document.createElement("details");
    const summary = details.appendChild(document.createElement("summary"));
    summary.append(...heading.childNodes);
    heading.replaceWith(details);
    details.append(...content);
    details.addEventListener("toggle", () => {
      if (!details.open) return;
      const pane = details.closest(".sp-completion-documentation");
      if (!(pane instanceof HTMLElement)) return;
      const heading = pane.firstElementChild;
      pane.scrollTop += details.getBoundingClientRect().top - pane.getBoundingClientRect().top
        - (heading?.getBoundingClientRect().height ?? 0) - 6;
    });
    i = end - 1;
  }
}

/** Servers can place a namespace block before the declaration. Stop at prose. */
function leadingDeclaration(panel: HTMLElement): HTMLElement | undefined {
  let declaration: HTMLElement | undefined;
  for (const section of panel.children) {
    for (const part of section.children) {
      const code = part.firstElementChild;
      if (part.localName !== "pre" || !(code instanceof HTMLElement) || code.localName !== "code") return declaration;
      declaration = code;
    }
  }
  return declaration;
}

/** Workspace documentation has no HTML execution, implicit navigation, or remote resources. */
export function hoverDocumentation(contents: LspMarkup | LspMarkup[], state?: EditorState, symbol?: DocumentationSymbol): HTMLElement {
  const panel = document.createElement("div");
  panel.className = "sp-lsp-hover";
  // Interactive documentation should not dismiss the parent completion
  // popup by taking focus away from the editor on a pointer click.
  panel.addEventListener("mousedown", (event) => {
    if (event.target instanceof Element && event.target.closest("summary")) event.preventDefault();
  });
  for (const part of Array.isArray(contents) ? contents : [contents]) {
    const section = panel.appendChild(document.createElement("div"));
    if (typeof part !== "string" && "language" in part) {
      section.appendChild(document.createElement("pre")).appendChild(documentationCode(part.value, state, part.language));
    } else if (typeof part === "string" || part.kind === "markdown") {
      const template = document.createElement("template");
      template.innerHTML = markdown.render(typeof part === "string" ? part : part.value);
      appendMarkup(template.content, section, state);
      arrangeSections(section);
    } else {
      section.className = "sp-lsp-hover-plaintext";
      section.textContent = part.value;
    }
  }
  const declaration = leadingDeclaration(panel);
  if (declaration) colorDocumentationSymbol(declaration, symbol, state);
  return panel;
}
