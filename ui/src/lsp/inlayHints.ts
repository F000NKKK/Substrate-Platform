import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, type DecorationSet } from "@codemirror/view";
import { toPosition, exactPositionOffset, type LspPosition } from "./convert";
import type { LspSession } from "./lspSession";
import { uriFromPath } from "./uri";

interface LabelPart { value: string }
interface InlayHint {
  position: LspPosition;
  label: string | LabelPart[];
  kind?: number;
  paddingLeft?: boolean;
  paddingRight?: boolean;
}

class HintWidget extends WidgetType {
  constructor(private readonly label: string, private readonly kind: number | undefined, private readonly left: boolean, private readonly right: boolean) { super(); }
  eq(other: HintWidget) { return this.label === other.label && this.kind === other.kind && this.left === other.left && this.right === other.right; }
  toDOM() {
    const span = document.createElement("span");
    span.className = "cm-lsp-inlay-hint" + (this.kind === 1 ? " cm-lsp-inlay-type" : this.kind === 2 ? " cm-lsp-inlay-parameter" : "");
    span.textContent = this.label;
    if (this.left) span.style.marginInlineStart = "0.4em";
    if (this.right) span.style.marginInlineEnd = "0.4em";
    return span;
  }
}

const replaceHints = StateEffect.define<DecorationSet>();
export const inlayHints = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (previous, tr) => {
    for (const effect of tr.effects) if (effect.is(replaceHints)) return effect.value;
    return tr.docChanged ? Decoration.none : previous;
  },
  provide: field => EditorView.decorations.from(field),
});



/** Server-supplied annotations only: never commit label text to the source. */
export function showInlayHints(view: EditorView, items: readonly InlayHint[], from: number, to: number) {
  const doc = view.state.doc;
  const hints = items.flatMap(item => {
    const offset = exactPositionOffset(doc, item?.position);
    if (offset === undefined || offset < from || offset > to) return [];
    const label = typeof item?.label === "string" ? item.label
      : Array.isArray(item?.label) && item.label.every(part => typeof part?.value === "string")
        ? item.label.map(part => part.value).join("") : "";
    if (!label || /[\r\n]/.test(label)) return [];
    const widget = new HintWidget(label, item.kind, item.paddingLeft === true, item.paddingRight === true);
    return [Decoration.widget({ widget, side: 1 }).range(offset)];
  });
  view.dispatch({ effects: replaceHints.of(Decoration.set(hints, true)) });
}

/** Request the visible source interval from the negotiated language server. */
export class InlayHintController {
  private supported = false;
  private disposed = false;
  private epoch = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private readonly stopRefresh: () => void;

  constructor(private readonly session: LspSession, private readonly path: string, private readonly view: EditorView, private readonly flush: () => Promise<boolean>) {
    this.stopRefresh = session.onInlayHintRefresh(() => this.schedule(80));
  }

  enable(capabilities: unknown) {
    this.supported = !!(capabilities as { inlayHintProvider?: unknown } | null)?.inlayHintProvider;
    this.schedule(80);
  }

  schedule(delay: number) {
    const epoch = ++this.epoch;
    clearTimeout(this.timer);
    if (!this.supported || this.disposed) return;
    const { doc } = this.view.state;
    const current = () => !this.disposed && epoch === this.epoch && this.view.state.doc === doc;
    this.timer = setTimeout(async () => {
      this.timer = undefined;
      try {
        if (!await this.flush() || !current()) return;
        const { from, to } = this.view.viewport;
        const result = await this.session.request<InlayHint[] | null>("textDocument/inlayHint", {
          textDocument: { uri: uriFromPath(this.path) },
          range: { start: toPosition(doc, from), end: toPosition(doc, to) },
        });
        if (current()) showInlayHints(this.view, Array.isArray(result) ? result : [], from, to);
      } catch {
        if (current()) showInlayHints(this.view, [], 0, doc.length);
      }
    }, delay);
  }

  destroy() {
    this.disposed = true;
    this.epoch++;
    clearTimeout(this.timer);
    this.stopRefresh();
  }
}
