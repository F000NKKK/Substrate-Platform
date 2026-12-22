import { createElement } from "react";
import { StateEffect, StateField } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { IconCode, IconExtract, IconFormat, IconInline, IconLightbulb, IconReplace } from "../infra/icons";
import { errorText, t } from "../infra/i18n";
import { reportError } from "../output/reportError";
import type { ContextMenuItem } from "../widgets/ContextMenu";
import type { LanguageCodeAction } from "./codeActions";

export interface CodeActionMenuState {
  readonly offset: number;
  readonly anchor?: {x:number;y:number};
  readonly items: ContextMenuItem[];
  readonly current: () => boolean;
}
const setMenu = StateEffect.define<CodeActionMenuState | null>();
export const codeActionMenu = StateField.define<CodeActionMenuState | null>({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(setMenu)) return effect.value;
    return transaction.docChanged || (transaction.selection && !transaction.startState.selection.eq(transaction.newSelection)) || transaction.reconfigured ? null : value;
  },
});
export function closeCodeActionMenu(view: EditorView) {
  if (view.state.field(codeActionMenu, false)) view.dispatch({ effects: setMenu.of(null) });
}
function actionGlyph(kind: string | undefined) {
  // Standard LSP kind prefixes, not language-specific action titles.
  if (kind === "quickfix" || kind?.startsWith("quickfix.")) return IconLightbulb;
  if (kind === "refactor.extract" || kind?.startsWith("refactor.extract.")) return IconExtract;
  if (kind === "refactor.inline" || kind?.startsWith("refactor.inline.")) return IconInline;
  if (kind === "refactor.rewrite" || kind?.startsWith("refactor.rewrite.")) return IconReplace;
  if (kind === "source" || kind?.startsWith("source.")) return IconFormat;
  return IconCode;
}

function actionIcon(kind: string | undefined) {
  const props = { size: 15, "data-code-action-icon": kind ?? "unknown" };
  return createElement(actionGlyph(kind), props);
}

export function openCodeActionMenu(view: EditorView, offset: number, actions: readonly LanguageCodeAction[], current: () => boolean, anchor?: {x:number;y:number}, pending = false) {
  if (!current()) return;
  const items = [...actions].sort((a,b) => Number(!!b.preferred) - Number(!!a.preferred)).map((action): ContextMenuItem => ({
    label: action.title,
    icon: actionIcon(action.kind),
    onSelect: () => {
      const valid = current();
      closeCodeActionMenu(view);
      view.focus();
      if (valid) void action.apply().catch(error => reportError(errorText(error)));
    },
  }));
  if (!items.length) items.push({ label: t(pending ? "Loading…" : "No available code actions."), disabled: true });
  view.dispatch({ effects: setMenu.of({ offset, items, current, anchor }) });
}
