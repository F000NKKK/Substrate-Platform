import { completionStatus } from "@codemirror/autocomplete";
import { Prec, StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, showTooltip, ViewPlugin, type Tooltip, type ViewUpdate } from "@codemirror/view";
import type { LspMarkup } from "./convert";
import { documentationCode } from "./documentationCode";
import { hoverDocumentation } from "./hoverDocumentation";
import type { LanguageIntelligenceProvider, LanguageRequest } from "./languageIntelligence";

export interface SignatureRequest extends LanguageRequest {
  readonly trigger?: string;
  readonly explicit: boolean;
  readonly retrigger: boolean;
  readonly signal: AbortSignal;
}

export interface LanguageSignature {
  readonly label: string;
  /** Optional UTF-16 range within the label. Providers resolve the active parameter. */
  readonly active?: { from: number; to: number };
  readonly documentation?: LspMarkup[];
}

type Registrations = readonly { provider: LanguageIntelligenceProvider }[];
const signatureDelay = 90;

function renderSignature(state: EditorState, signature: LanguageSignature): HTMLElement {
  const panel = document.createElement("div");
  panel.className = "sp-parameter-info";
  const pre = panel.appendChild(document.createElement("pre"));
  pre.appendChild(documentationCode(signature.label, state, undefined, signature.active));
  if (signature.documentation?.length) panel.appendChild(hoverDocumentation(signature.documentation, state));
  return panel;
}

/** One Parameter Info popup per editor. No syntax rules or language names live here. */
export function signatureHelp(registrations: (state: EditorState) => Registrations): Extension {
  const setSignature = StateEffect.define<Tooltip | null>();
  const current = StateField.define<Tooltip | null>({
    create: () => null,
    update(value, transaction) {
      for (const effect of transaction.effects) if (effect.is(setSignature)) return effect.value;
      if (transaction.docChanged || (transaction.selection && !transaction.startState.selection.eq(transaction.state.selection))
          || registrations(transaction.startState) !== registrations(transaction.state)) return null;
      return value;
    },
    provide: (field) => showTooltip.from(field),
  });

  const controller = ViewPlugin.fromClass(class {
    private following = false;
    private timer?: ReturnType<typeof setTimeout>;
    private pending?: AbortController;

    constructor(private readonly view: EditorView) {}

    update(update: ViewUpdate) {
      if (registrations(update.startState) !== registrations(update.state)) {
        this.cancel();
        return;
      }
      if (!update.docChanged && update.startState.selection.eq(update.state.selection)) return;
      const typed = update.transactions.some((transaction) => transaction.isUserEvent("input.type"));
      this.queue(false, typed);
    }

    private cancel() {
      this.following = false;
      clearTimeout(this.timer);
      this.pending?.abort();
      this.pending = undefined;
    }

    dismiss() {
      const wasFollowing = this.following;
      const wasVisible = !!this.view.state.field(current, false);
      this.cancel();
      if (wasVisible) this.view.dispatch({ effects: setSignature.of(null) });
      return wasFollowing || wasVisible;
    }

    destroy() { this.cancel(); }

    queue(explicit: boolean, typed = false): boolean {
      const { view } = this;
      const state = view.state;
      const entries = registrations(state);
      const caret = state.selection.main;
      const before = typed ? state.sliceDoc(state.doc.lineAt(caret.head).from, caret.head) : "";
      const retrigger = this.following;
      const providers = entries.flatMap(({ provider }) => {
        if (!provider.signatures) return [];
        const trigger = typed ? provider.signatureTriggers?.find((value) => value && before.endsWith(value)) : undefined;
        return trigger || explicit || retrigger ? [{ provider, trigger }] : [];
      });
      this.cancel();
      if (!providers.length || !caret.empty || (!explicit && !view.hasFocus)) return false;
      const cancellation = new AbortController();
      this.pending = cancellation;
      this.following = true;
      const valid = () => !cancellation.signal.aborted
        && view.state.doc === state.doc && view.state.selection.eq(state.selection)
        && registrations(view.state) === entries;
      const fetch = async () => {
        if (!valid()) return;
        const text = state.doc.toString();
        let signature: LanguageSignature | null = null;
        for (const { provider, trigger } of providers) {
          signature = await provider.signatures?.({ view, offset: caret.head, text, trigger, explicit, retrigger, signal: cancellation.signal })
            .catch(() => null) ?? null;
          if (!valid()) return;
          if (signature?.label) break;
        }
        this.pending = undefined;
        this.following = !!signature?.label;
        const hit = signature;
        view.dispatch({ effects: setSignature.of(hit?.label ? {
          pos: caret.head, above: true,
          create: () => ({ dom: renderSignature(view.state, hit) }),
        } : null) });
      };
      this.timer = setTimeout(() => void fetch(), explicit ? 0 : signatureDelay);
      return true;
    }
  });

  return [
    current, controller,
    Prec.high(keymap.of([
      { key: "Mod-Shift-Space", run: (view) => view.plugin(controller)?.queue(true) ?? false },
      { key: "Escape", run: (view) =>
        completionStatus(view.state) === null && (view.plugin(controller)?.dismiss() ?? false) },
    ])),
    EditorView.domEventHandlers({
      blur: (event, view) => {
        if (event.relatedTarget instanceof Element && event.relatedTarget.closest(".sp-parameter-info")) return;
        view.plugin(controller)?.dismiss();
      },
    }),
  ];
}
