import { StateEffect, StateField, type Text } from "@codemirror/state";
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

const replaceHints = StateEffect.define<{ from: number; to: number; hints: DecorationSet }>();
export const inlayHints = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (previous, tr) => {
    let next = tr.docChanged ? previous.map(tr.changes) : previous;
    for (const effect of tr.effects) if (effect.is(replaceHints)) {
      const { from, to, hints } = effect.value;
      const add = [];
      for (let cursor = hints.iter(); cursor.value; cursor.next()) add.push(cursor.value.range(cursor.from, cursor.to));
      // A fresh page replaces its own hints atomically. Unqueried pages keep
      // their mapped, noninteractive visual hints until scrolled into view.
      next = next.update({ filter: offset => offset < from || offset > to, add, sort: true });
    }
    return next;
  },
  provide: field => EditorView.decorations.from(field),
});



/** Server-supplied annotations only: never commit label text to the source. */
export function showInlayHints(view: EditorView, items: readonly InlayHint[], from: number, to: number) {
  const doc = view.state.doc;
  const seen = new Set<string>();
  const hints = items.flatMap(item => {
    const offset = exactPositionOffset(doc, item?.position);
    if (offset === undefined || offset < from || offset > to) return [];
    const label = typeof item?.label === "string" ? item.label
      : Array.isArray(item?.label) && item.label.every(part => typeof part?.value === "string")
        ? item.label.map(part => part.value).join("") : "";
    if (!label || /[\r\n]/.test(label)) return [];
    const key = JSON.stringify([offset, label, item.kind, item.paddingLeft === true, item.paddingRight === true]);
    if (seen.has(key)) return [];
    seen.add(key);
    const widget = new HintWidget(label, item.kind, item.paddingLeft === true, item.paddingRight === true);
    return [Decoration.widget({ widget, side: 1 }).range(offset)];
  });
  view.dispatch({ effects: replaceHints.of({ from, to, hints: Decoration.set(hints, true) }) });
}

const PAGE_LINES = 128;

function visiblePages(doc: Text, ranges: readonly { from: number; to: number }[]): number[] {
  const pages = new Set<number>();
  for (const range of ranges) {
    const first = Math.floor((doc.lineAt(range.from).number - 1) / PAGE_LINES);
    const last = Math.floor((doc.lineAt(range.to).number - 1) / PAGE_LINES);
    for (let page = first; page <= last; page++) pages.add(page);
  }
  return [...pages];
}

/** Retain annotations in stable line pages for the exact document revision. */
export class InlayHintController {
  private supported = false;
  private disposed = false;
  private epoch = 0;
  private doc?: Text;
  private pages = new Set<number>();
  private running?: number;
  private timer?: ReturnType<typeof setTimeout>;
  private readonly stopRefresh: () => void;

  constructor(private readonly session: LspSession, private readonly path: string, private readonly view: EditorView, private readonly flush: () => Promise<boolean>) {
    this.stopRefresh = session.onInlayHintRefresh(() => this.invalidate(80));
  }

  enable(capabilities: unknown) {
    this.supported = !!(capabilities as { inlayHintProvider?: unknown } | null)?.inlayHintProvider;
    this.schedule(80);
  }

  invalidate(delay: number) {
    this.epoch++;
    this.doc = this.view.state.doc;
    this.pages.clear();
    this.running = undefined;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.schedule(delay);
  }

  schedule(delay: number) {
    if (!this.supported || this.disposed) return;
    const doc = this.view.state.doc;
    if (this.doc !== doc) { this.invalidate(delay); return; }
    if (this.timer !== undefined || this.running === this.epoch || !this.missing(doc).length) return;
    const epoch = this.epoch;
    const current = () => !this.disposed && epoch === this.epoch && this.view.state.doc === doc;
    this.timer = setTimeout(async () => {
      this.timer = undefined;
      if (!current()) return;
      this.running = epoch;
      let failed = false;
      try {
        if (!await this.flush() || !current()) { failed = true; return; }
        // Observe the actual viewport after the debounce, not when scheduled.
        for (const page of this.missing(doc)) {
          if (!current()) return;
          const from = doc.line(page * PAGE_LINES + 1).from;
          const to = doc.line(Math.min(doc.lines, (page + 1) * PAGE_LINES)).to;
          const result = await this.session.request<InlayHint[] | null>("textDocument/inlayHint", {
            textDocument: { uri: uriFromPath(this.path) },
            range: { start: toPosition(doc, from), end: toPosition(doc, to) },
          });
          if (!current()) return;
          this.pages.add(page);
          showInlayHints(this.view, Array.isArray(result) ? result : [], from, to);
        }
      } catch {
        // A failed range must not erase already rendered, unrelated ranges.
        failed = true;
      } finally {
        if (current()) {
          this.running = undefined;
          if (!failed) this.schedule(0);
        }
      }
    }, delay);
  }

  private missing(doc: Text) {
    return visiblePages(doc, this.view.visibleRanges).filter(page => !this.pages.has(page));
  }

  destroy() {
    this.disposed = true;
    this.epoch++;
    clearTimeout(this.timer);
    this.stopRefresh();
    this.pages.clear();
  }
}
