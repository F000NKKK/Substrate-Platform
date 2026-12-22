import { createElement } from "react";
import { StateEffect, StateField } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { IconCheck, IconCode } from "../infra/icons";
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
export function openCodeActionMenu(view: EditorView, offset: number, actions: readonly LanguageCodeAction[], current: () => boolean, anchor?: {x:number;y:number}, pending = false) {
  if (!current()) return;
  const items = [...actions].sort((a,b) => Number(!!b.preferred) - Number(!!a.preferred)).map((action): ContextMenuItem => ({
    label: action.title,
    icon: createElement(action.preferred ? IconCheck : IconCode, { size: 15 }),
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
