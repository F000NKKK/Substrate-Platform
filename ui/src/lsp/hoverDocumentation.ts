import markdownIt from "markdown-it";
import type { LspMarkup } from "./convert";

const markdown = markdownIt({ html: false });
const safeTags = new Set("p strong em s pre code ul ol li blockquote h1 h2 h3 h4 h5 h6 hr br table thead tbody tr th td".split(" "));

/** Copy text and formatting from an inert template, never URLs or attributes. */
function appendMarkup(source: Node, target: Node) {
  for (const child of source.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) target.appendChild(document.createTextNode(child.textContent ?? ""));
    if (child instanceof Element) {
      const tag = child.localName;
      appendMarkup(child, safeTags.has(tag) ? target.appendChild(document.createElement(tag)) : target);
    }
  }
}

/** Documentation comes from workspace files. A tooltip must not load remote images
 * or open links implicitly, and plaintext from the server must stay plaintext. */
export function hoverDocumentation(contents: LspMarkup | LspMarkup[]): HTMLElement {
  const panel = document.createElement("div");
  panel.className = "sp-lsp-hover";
  for (const part of Array.isArray(contents) ? contents : [contents]) {
    const section = panel.appendChild(document.createElement("div"));
    if (typeof part !== "string" && "language" in part) {
      section.appendChild(document.createElement("pre"))
        .appendChild(document.createElement("code")).textContent = part.value;
    } else if (typeof part === "string" || part.kind === "markdown") {
      const template = document.createElement("template");
      template.innerHTML = markdown.render(typeof part === "string" ? part : part.value);
      appendMarkup(template.content, section);
    } else {
      section.className = "sp-lsp-hover-plaintext";
      section.textContent = part.value;
    }
  }
  return panel;
}
