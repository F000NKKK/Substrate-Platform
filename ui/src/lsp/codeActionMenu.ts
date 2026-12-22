import { StateEffect, StateField } from "@codemirror/state";
import { showTooltip, type EditorView, type Tooltip } from "@codemirror/view";
import { errorText, t } from "../infra/i18n";
import { reportError } from "../output/reportError";
import type { LanguageCodeAction } from "./codeActions";

const setMenu = StateEffect.define<Tooltip | null>();
export const codeActionMenu = StateField.define<Tooltip | null>({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(setMenu)) return effect.value;
    return transaction.docChanged || transaction.selection ? null : value;
  },
  provide: field => showTooltip.from(field),
});

export function closeCodeActionMenu(view: EditorView) {
  if (view.state.field(codeActionMenu, false)) view.dispatch({effects:setMenu.of(null)});
}

export function openCodeActionMenu(view:EditorView, offset:number, actions:readonly LanguageCodeAction[], current:()=>boolean) {
  closeCodeActionMenu(view);
  if (!actions.length) return;
  view.dispatch({effects:setMenu.of({pos:offset,above:false,create:()=>{
    const dom=document.createElement("div");
    dom.className="sp-code-action-menu";
    dom.setAttribute("role","menu");
    dom.setAttribute("aria-label",t("Quick Actions and Refactorings"));
    const close=(focus=true)=>{closeCodeActionMenu(view);if(focus)view.focus();};
    const dismiss=(event:PointerEvent)=>{if(!(event.target instanceof Node)||!dom.contains(event.target))close(false);};
    const sorted=[...actions].sort((a,b)=>Number(!!b.preferred)-Number(!!a.preferred));
    const buttons=sorted.map(action=>{
      const button=dom.appendChild(document.createElement("button"));
      button.type="button";
      button.setAttribute("role","menuitem");
      button.textContent=action.title;
      button.addEventListener("click",()=>{
        const valid=current();
        close();
        if(valid)void action.apply().catch(error=>reportError(errorText(error)));
      });
      return button;
    });
    dom.addEventListener("keydown",event=>{
      const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
      let next:number;
      switch(event.key){
        case "ArrowDown":next=(index+1)%buttons.length;break;
        case "ArrowUp":next=(index-1+buttons.length)%buttons.length;break;
        case "Home":next=0;break;
        case "End":next=buttons.length-1;break;
        case "Escape":case "Tab":event.preventDefault();event.stopPropagation();close();return;
        default:return;
      }
      event.preventDefault();event.stopPropagation();buttons[next]?.focus();
    });
    return {dom,mount(){window.addEventListener("pointerdown",dismiss,true);buttons[0]?.focus({preventScroll:true});},destroy(){window.removeEventListener("pointerdown",dismiss,true);}};
  }})});
}
