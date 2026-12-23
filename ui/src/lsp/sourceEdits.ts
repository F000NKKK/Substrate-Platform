import { diff } from "@codemirror/merge";
import { Facet, type ChangeSet, type EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { LanguageTextEdit } from "./languageIntelligence";

/** On-type formatting is opt-out and always requires server capabilities. */
export const formatOnTypeEnabled=Facet.define<boolean,boolean>({combine:values=>values[0]??true});
const explicitFormatting=new WeakMap<EditorView,number>();
export function formattingGeneration(view:EditorView):number{return explicitFormatting.get(view)??0;}
export function invalidateOnTypeFormatting(view:EditorView):void{explicitFormatting.set(view,formattingGeneration(view)+1);}

/** Preserve the unchanged islands inside coarse server replacements. The
 * exact server-proposed document remains authoritative, even if diffing
 * falls back to a coarser change under its bounded scan budget. */
export function refinedSourceChanges(state:EditorState,edits:readonly LanguageTextEdit[]):ChangeSet {
  const original=state.changes(edits);
  const fine=edits.flatMap(({from,to,insert})=>{
    const old=state.doc.sliceString(from,to),next=state.toText(insert).toString();
    return diff(old,next,{scanLimit:10000,timeout:50}).map(change=>({
      from:from+change.fromA,to:from+change.toA,insert:next.slice(change.fromB,change.toB),
    }));
  });
  const refined=state.changes(fine);
  return refined.apply(state.doc).eq(original.apply(state.doc))?refined:original;
}
