import type { Language } from "@codemirror/language";
import { Facet } from "@codemirror/state";
import { openLink } from "../infra/host/openLink";
import { errorText } from "../infra/i18n";
import { reportError } from "../output/reportError";

export interface DocumentationReference {
  from: number;
  to: number;
  url: string;
  title?: string;
}

/** Language adapters may link syntax in a sample without inventing file positions. */
export const documentationReferences = Facet.define<(tree: ReturnType<Language["parser"]["parse"]>, source: string) => readonly DocumentationReference[]>();

/** References are inert until a deliberate click. Never load images or open local paths. */
export function documentationLink(url: string | null, title?: string): HTMLAnchorElement | undefined {
  if (!url || !/^https?:\/\//i.test(url)) return;
  let target: URL;
  try { target = new URL(url); } catch { return; }
  if (target.username || target.password) return;
  const link = document.createElement("a");
  link.className = "sp-doc-link";
  link.href = target.href;
  link.rel = "noopener noreferrer";
  if (title) link.title = title;
  link.addEventListener("mousedown", (event) => event.preventDefault());
  link.addEventListener("click", (event) => {
    event.preventDefault();
    void openLink(target.href).catch((error) => reportError(errorText(error)));
  });
  link.addEventListener("auxclick", (event) => event.preventDefault());
  return link;
}
