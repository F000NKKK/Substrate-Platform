import { StateEffect, StateField } from "@codemirror/state";
import { showTooltip, type EditorView, type Tooltip } from "@codemirror/view";
import { t } from "../infra/i18n/i18n";
import { errorText } from "../infra/i18n";
import { unchanged, type RenameDocumentEdit } from "./rename";
import { pathFromUri } from "./uri";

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
        if (event.key === "Escape") { event.preventDefault(); close(); }
        event.stopPropagation();
      });
      dom.addEventListener("submit",event => {
        event.preventDefault();
        if (pending || submit.disabled) return;
        if (!active()) { close(); return; }
        if (plan) {
          if (plan.some(edit => !unchanged(edit))) {
            reset(); status.textContent = t("Source changed; repeat the rename."); return;
          }
          // Validate every edit before the first transaction. Use one
          // normal undoable transaction per editor, never mutate files on disk.
          const edits = plan;
          close();
          for (const edit of edits) edit.view.dispatch({changes:edit.changes,userEvent:"input.rename"});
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
            for (const edit of result) {
              const section = details.appendChild(document.createElement("section"));
              const title = section.appendChild(document.createElement("div"));
              title.className = "sp-rename-file";
              const path = pathFromUri(edit.uri) ?? edit.uri;
              title.textContent = path.split(/[\\/]/).pop() || path;
              title.title = path;
              for (const change of edit.changes) {
                const row = section.appendChild(document.createElement("div"));
                row.className = "sp-rename-change";
                const line = edit.doc.lineAt(change.from);
                const withinLine = change.to <= line.to && !change.insert.includes("\n");
                const prefix = withinLine ? edit.doc.sliceString(line.from, change.from) : "";
                const suffix = withinLine ? edit.doc.sliceString(change.to, line.to) : "";
                const render = (replacement: string, added: boolean) => {
                  const content = row.appendChild(document.createElement("div"));
                  content.className = "sp-rename-diff-line";
                  const location = content.appendChild(document.createElement("span"));
                  location.className = "sp-rename-diff-number";
                  location.textContent = (added ? "+ " : "− ") + line.number;
                  const code = content.appendChild(document.createElement("code"));
                  code.append(document.createTextNode(prefix));
                  const marked = code.appendChild(document.createElement(added ? "ins" : "del"));
                  marked.textContent = replacement;
                  code.append(document.createTextNode(suffix));
                };
                render(edit.doc.sliceString(change.from,change.to),false);
                render(change.insert,true);
              }
            }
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
