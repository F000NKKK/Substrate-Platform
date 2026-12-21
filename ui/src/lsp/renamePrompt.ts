import { StateEffect, StateField } from "@codemirror/state";
import { showTooltip, type EditorView, type Tooltip } from "@codemirror/view";
import { t } from "../infra/i18n/i18n";
import { errorText } from "../infra/i18n";
import { messageDialog } from "../widgets/Dialog";
import type { RenameDocumentEdit } from "./rename";
import { applyRenamePlan } from "./renameApply";
import { renamePreview } from "./renamePreview";

const setPrompt = StateEffect.define<Tooltip | null>();
export const inlineRename = StateField.define<Tooltip | null>({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(setPrompt)) return effect.value;
    return transaction.docChanged ? null : value;
  },
  provide: field => showTooltip.from(field),
});

export function inlineRenameActive(view: EditorView): boolean {
  return !!view.state.field(inlineRename, false);
}

export function openInlineRename(view: EditorView, offset: number, placeholder: string,
  current: () => boolean, request: (name: string) => Promise<readonly RenameDocumentEdit[] | null>) {
  view.dispatch({effects:setPrompt.of({
    pos:offset, above:true,
    create: () => {
      const dom = document.createElement("form");
      dom.className = "sp-rename-prompt";
      dom.setAttribute("aria-label",t("Rename Symbol"));
      const label = dom.appendChild(document.createElement("label"));
      label.textContent = t("Rename Symbol");
      const input = label.appendChild(document.createElement("input"));
      input.type = "text";
      input.value = placeholder;
      input.setAttribute("aria-label",t("New name"));
      const status = dom.appendChild(document.createElement("div"));
      status.className = "sp-rename-status";
      status.setAttribute("role","status");
      const details = dom.appendChild(document.createElement("div"));
      details.className = "sp-rename-preview";
      const buttons = dom.appendChild(document.createElement("div"));
      buttons.className = "sp-rename-actions";
      const cancel = buttons.appendChild(document.createElement("button"));
      cancel.type = "button";
      cancel.textContent = t("Cancel");
      const submit = buttons.appendChild(document.createElement("button"));
      submit.type = "submit";
      submit.textContent = t("Preview");
      let pending = false, disposed = false;
      let plan: readonly RenameDocumentEdit[] | undefined;
      const active = () => !disposed && dom.isConnected && current();
      const close = () => { if (!disposed) { view.dispatch({effects:setPrompt.of(null)}); view.focus(); } };
      function reset() {
        plan = undefined;
        status.textContent = "";
        details.replaceChildren();
        submit.textContent = t("Preview");
        submit.disabled = pending || !input.value || input.value === placeholder;
      }
      input.addEventListener("input",reset);
      cancel.addEventListener("click",close);
      dom.addEventListener("keydown",event => {
        if (event.key === "Escape") { event.preventDefault(); if(!cancel.disabled)close(); }
        event.stopPropagation();
      });
      dom.addEventListener("submit",event => {
        event.preventDefault();
        if (pending || submit.disabled) return;
        if (!active()) { close(); return; }
        if (plan) {
          const edits = plan;
          pending = true;
          submit.disabled = true;
          input.disabled = true;
          cancel.disabled = true;
          status.textContent = t("Applying rename…");
          void applyRenamePlan(edits,current).then(close,error=>{
            if(!disposed){pending=false;cancel.disabled=false;input.disabled=false;reset();status.textContent=errorText(error);}
            else void messageDialog({title:t("Rename Symbol"),message:errorText(error)});
          });
          return;
        }
        const requestedName = input.value;
        pending = true;
        submit.disabled = true;
        input.disabled = true;
        status.textContent = t("Checking rename…");
        void (async () => {
          try {
            const result = await request(requestedName);
            if (!active()) { close(); return; }
            if (!result?.length) throw new Error(t("The language server did not return rename edits."));
            plan = result;
            status.textContent = t("Edits: {count} · Files: {files}", {count:String(result.reduce((sum, item) => sum + item.changes.length,0)),files:String(result.length)});
            details.replaceChildren(renamePreview(result, view));
            submit.textContent = t("Apply");
          } catch (error) {
            if (active()) status.textContent = errorText(error);
            else close();
          } finally {
            pending = false;
            if (active()) { input.disabled = false; submit.disabled = false; input.focus(); }
          }
        })();
      });
      reset();
      return {dom,mount() { input.focus(); input.select(); },destroy() { disposed = true; }};
    },
  })});
}
