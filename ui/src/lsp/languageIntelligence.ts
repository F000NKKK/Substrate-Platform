import { acceptCompletion, autocompletion, completionStatus, type CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { Prec } from "@codemirror/state";
import { EditorView, hoverTooltip, keymap, ViewPlugin } from "@codemirror/view";
import { openFile, type FileOpenRequest } from "../documents/fileOpenBus";
import { hoverDocumentation } from "./hoverDocumentation";
import type { LspMarkup } from "./convert";
import { languageSymbols, symbolDefinitionAt, symbolHoverAt } from "./languageSymbols";
import "./lsp.css";

export interface LanguageRequest {
  readonly view: EditorView;
  readonly offset: number;
  readonly text: string;
}

export interface CompletionRequest extends LanguageRequest {
  readonly wordStart: number;
  readonly explicit: boolean;
  readonly trigger?: string;
  readonly signal: AbortSignal;
}

export interface LanguageHover {
  from: number;
  to?: number;
  contents: LspMarkup | LspMarkup[];
  location?: string;
}

export type LanguageDefinition = { open: FileOpenRequest } | { from: number; to: number };

export interface LanguageIntelligenceProvider {
  /** Character sequences that request completion even without an identifier. */
  readonly triggers?: readonly string[];
  complete?(request: CompletionRequest): Promise<CompletionResult | null>;
  hover?(request: LanguageRequest): Promise<LanguageHover | null>;
  definition?(request: LanguageRequest): Promise<LanguageDefinition | undefined>;
}

const identifierBefore = /[\p{Alphabetic}\p{Mark}\p{Number}_$]+$/u;

export function languageCompletionSource(provider: LanguageIntelligenceProvider) {
  return async (context: CompletionContext): Promise<CompletionResult | null> => {
    const { state, view, pos } = context;
    if (!view || state.readOnly || !provider.complete) return null;
    const word = context.matchBefore(identifierBefore);
    const lineStart = state.doc.lineAt(pos).from;
    const before = state.doc.sliceString(lineStart, pos);
    const triggered = provider.triggers?.find((trigger) => before.endsWith(trigger));
    if (!context.explicit && !word && !triggered) return null;
    const cancellation = new AbortController();
    context.addEventListener("abort", () => cancellation.abort(), { onDocChange: true });
    try {
      const result = await provider.complete({
        view, offset: pos, text: state.doc.toString(),
        wordStart: word?.from ?? pos, explicit: context.explicit, trigger: triggered, signal: cancellation.signal,
      });
      if (context.aborted || cancellation.signal.aborted || view.state.doc !== state.doc || !result?.options.length) return null;
      const to = result.to ?? pos;
      if (!(Number.isSafeInteger(result.from) && Number.isSafeInteger(to)
          && 0 <= result.from && result.from <= pos && pos <= to && to <= state.doc.length)) return null;
      return result;
    } catch {
      return null;
    }
  };
}

function applyDefinition(view: EditorView, definition: LanguageDefinition) {
  if ("open" in definition) openFile(definition.open);
  else view.dispatch({
    selection: { anchor: definition.from, head: definition.to },
    effects: EditorView.scrollIntoView(definition.from, { y: "center" }),
  });
}

const linking = ViewPlugin.fromClass(class {
  constructor(readonly view: EditorView) {}
  show(active: boolean) { this.view.dom.classList.toggle("cm-language-linking", active); }
  destroy() { this.show(false); }
});

/** One editor mechanism for any protocol that can supply language intelligence. */
export function languageIntelligence(
  provider: LanguageIntelligenceProvider = {}, { shiftClick = false }: { shiftClick?: boolean } = {},
) {
  const request = (view: EditorView, offset: number): LanguageRequest =>
    ({ view, offset, text: view.state.doc.toString() });
  function go(view: EditorView, position: number, keyboard = false): boolean {
    const cached = symbolDefinitionAt(view, position, keyboard);
    if (cached) {
      applyDefinition(view, cached);
      return true;
    }
    if (!provider.definition) return false;
    const doc = view.state.doc;
    void provider.definition(request(view, position)).then((result) => {
      if (result && view.state.doc === doc && view.dom.isConnected) applyDefinition(view, result);
    }).catch(() => {});
    return true;
  }
  const hover = hoverTooltip(async (view, pos, side) => {
    const doc = view.state.doc;
    const local = symbolHoverAt(view, side < 0 && pos > 0 ? pos - 1 : pos);
    const hit = local ?? await provider.hover?.(request(view, pos)).catch(() => null);
    if (!hit || view.state.doc !== doc) return null;
    return {
      pos: hit.from, end: hit.to, above: true,
      create: () => {
        const dom = hoverDocumentation(hit.contents);
        if (hit.location) {
          const location = dom.appendChild(document.createElement("small"));
          location.className = "cm-language-hover-location";
          location.textContent = hit.location;
        }
        return { dom };
      },
    };
  });

  return [
    languageSymbols,
    provider.complete ? autocompletion({ override: [languageCompletionSource(provider)] }) : [],
    hover,
    linking,
    Prec.highest(keymap.of([{ key: "Tab", run: (view) =>
      completionStatus(view.state) === "active" && acceptCompletion(view),
    }])),
    keymap.of([{ key: "F12", run: (view) => go(view, view.state.selection.main.head, true) }]),
    EditorView.domEventHandlers({
      keydown: (event, view) => { if (shiftClick && event.key === "Shift") view.plugin(linking)?.show(true); },
      keyup: (event, view) => { if (event.key === "Shift") view.plugin(linking)?.show(false); },
      blur: (_event, view) => { view.plugin(linking)?.show(false); },
      mousemove: (event, view) => { view.plugin(linking)?.show(event.ctrlKey || event.metaKey || (shiftClick && event.shiftKey)); },
      mousedown: (event, view) => {
        const shift = shiftClick && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey;
        if (!(event.ctrlKey || event.metaKey || shift) || event.button !== 0) return false;
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
        if (pos === null || (shift && provider.definition && view.state.wordAt(pos) === null) || !go(view, pos)) return false;
        event.preventDefault();
        return true;
      },
    }),
    EditorView.theme({
      "&.cm-language-linking .cm-language-definition:hover": { cursor: "pointer", textDecoration: "underline" },
      ".cm-language-hover-location": { display: "block", opacity: "0.75", marginTop: "0.5em" },
    }),
  ];
}
