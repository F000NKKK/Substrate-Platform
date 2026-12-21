import { highlightingFor, syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import { highlightTree } from "@lezer/highlight";
import { kindClass, languageSymbols } from "./languageSymbols";

/** Render a real document interval using its existing parser highlight and
 * the analyzer's semantic ranges, without reparsing or matching spellings. */
export function sourceFragment(state: EditorState, from: number, to: number): DocumentFragment {
  const fragment = document.createDocumentFragment();
  if (from >= to) return fragment;
  const lexical: {from:number;to:number;classes:string}[] = [];
  highlightTree(syntaxTree(state),{style:tags=>highlightingFor(state,tags)},(start,end,classes)=>{
    if (start < to && end > from) lexical.push({from:Math.max(from,start),to:Math.min(to,end),classes});
  },from,to);
  const semantic = (state.field(languageSymbols,false)?.ranges ?? [])
    .filter(r=>r.from<to && r.to>from)
    .map(r=>({from:Math.max(from,r.from),to:Math.min(to,r.to),classes:kindClass(r.kind)}));
  const points = [...new Set([from,to,...[...lexical,...semantic].flatMap(range=>[range.from,range.to])])].sort((a,b)=>a-b);
  for(let i=1;i<points.length;i++){
    const left=points[i-1],right=points[i],text=state.doc.sliceString(left,right);
    const classes=[lexical.find(r=>r.from<=left&&r.to>=right)?.classes,
      semantic.find(r=>r.from<=left&&r.to>=right)?.classes].filter(Boolean).join(" ");
    if(classes){const span=fragment.appendChild(document.createElement("span"));span.className=classes;span.textContent=text;}
    else fragment.append(document.createTextNode(text));
  }
  return fragment;
}

/** The edit replaces exactly one analyzer-provided symbol; its new name
 * earns that same role, not a local guess based on its spelling. */
export function renamedSymbolClass(state: EditorState, from: number, to: number): string | undefined {
  const symbol=state.field(languageSymbols,false)?.ranges.find(range=>range.from===from&&range.to===to);
  return symbol&&kindClass(symbol.kind);
}
