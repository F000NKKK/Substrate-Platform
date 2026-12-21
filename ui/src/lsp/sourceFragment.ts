import { highlightingFor, syntaxTree, language } from "@codemirror/language";
import type { EditorState, Text } from "@codemirror/state";
import { highlightTree } from "@lezer/highlight";
import { kindClass, languageSymbols, type SymbolRange } from "./languageSymbols";

/** Render a real document interval using its existing parser highlight and
 * the analyzer's semantic ranges, without reparsing or matching spellings. */
export interface PreviewSource {doc:Text;tree?:ReturnType<typeof syntaxTree>;semantic:readonly SymbolRange[]}

export function previewSource(state:EditorState,doc:Text,semantic:readonly SymbolRange[]=[]):PreviewSource{
  return {doc,tree:state.facet(language)?.parser.parse(doc.toString()),semantic};
}
export function sourceFragment(state: EditorState, from: number, to: number, source?:PreviewSource): DocumentFragment {
  const fragment = document.createDocumentFragment();
  if (from >= to) return fragment;
  const lexical: {from:number;to:number;classes:string}[] = [];
  const tree=source?source.tree:syntaxTree(state);
  if(tree)highlightTree(tree,{style:tags=>highlightingFor(state,tags)},(start,end,classes)=>{
    if (start < to && end > from) lexical.push({from:Math.max(from,start),to:Math.min(to,end),classes});
  },from,to);
  const semantic = (source?.semantic ?? state.field(languageSymbols,false)?.ranges ?? [])
    .filter(r=>r.from<to && r.to>from)
    .map(r=>({from:Math.max(from,r.from),to:Math.min(to,r.to),classes:kindClass(r.kind, r.deprecated)}));
  const points = [...new Set([from,to,...[...lexical,...semantic].flatMap(range=>[range.from,range.to])])].sort((a,b)=>a-b);
  for(let i=1;i<points.length;i++){
    const left=points[i-1],right=points[i],text=(source?.doc??state.doc).sliceString(left,right);
    const classes=[lexical.find(r=>r.from<=left&&r.to>=right)?.classes,
      semantic.find(r=>r.from<=left&&r.to>=right)?.classes].filter(Boolean).join(" ");
    if(classes){const span=fragment.appendChild(document.createElement("span"));span.className=classes;span.textContent=text;}
    else fragment.append(document.createTextNode(text));
  }
  return fragment;
}

/** The edit replaces exactly one analyzer-provided symbol; its new name
 * earns that same role, not a local guess based on its spelling. */
export function renamedSymbolClass(state: EditorState, from: number, to: number, source?:PreviewSource): string | undefined {
  const symbol=(source?.semantic ?? state.field(languageSymbols,false)?.ranges)?.find(range=>range.from===from&&range.to===to);
  return symbol&&kindClass(symbol.kind, symbol.deprecated);
}
