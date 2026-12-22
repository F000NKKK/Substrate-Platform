import { ChangeSet,Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { t } from "../infra/i18n/i18n";
import { proposedDocument,type RenameDocumentEdit } from "./rename";
import { pathFromUri } from "./uri";
import { sourceFragment, renamedSymbolClass, previewSource } from "./sourceFragment";
import { languageSymbols,type SymbolRange } from "./languageSymbols";

function originalRanges(edit:RenameDocumentEdit):readonly SymbolRange[]{
  return edit.disk?.semantic??(edit.view.state.doc===edit.doc?edit.view.state.field(languageSymbols,false)?.ranges:undefined)??[];
}

// When a provider has no proposed-snapshot API, exact, uniquely relocated
// text can keep the original analyzer roles. Never classify by spelling.
function movedRanges(edit:RenameDocumentEdit,all:readonly RenameDocumentEdit[]):readonly SymbolRange[]{
  if(!edit.created)return [];
  const text=proposedDocument(edit).toString(),needle=text.trim();
  if(!needle)return [];
  const at=text.indexOf(needle);
  const hits:{source:RenameDocumentEdit;from:number}[]=[];
  for(const source of all){
    if(source===edit||source.created)continue;
    for(const change of source.changes){
      const removed=source.doc.sliceString(change.from,change.to),offset=removed.indexOf(needle);
      if(offset<0)continue;
      if(removed.indexOf(needle,offset+1)>=0)return [];
      hits.push({source,from:change.from+offset});
    }
  }
  if(hits.length!==1)return [];
  const {source,from}=hits[0],end=from+needle.length;
  return originalRanges(source).filter(range=>range.from>=from&&range.to<=end)
    .map(range=>({...range,from:at+range.from-from,to:at+range.to-from}));
}

function renderChanges(edit: RenameDocumentEdit, parent: HTMLElement, all:readonly RenameDocumentEdit[], navigate?: (edit: RenameDocumentEdit, from: number) => void) {
  const viewState=edit.view.state;
  const source=edit.disk?previewSource(viewState,edit.doc,edit.disk.semantic):undefined;
  // Parse the proposed complete source once per expanded file. New
  // declarations earn lexical highlighting without pretending that an
  // analyzer has already classified the not-yet-applied document.
  const insertions=edit.changes.map(change=>Text.of(change.insert.split(/\r\n|\r|\n/)));
  const changed=proposedDocument(edit);
  const beforeRanges=originalRanges(edit);
  const mapping=ChangeSet.of(edit.changes.map((change,i)=>({...change,insert:insertions[i]})),edit.doc.length);
  const retained=beforeRanges.flatMap(range=>{
    if(edit.changes.some(change=>range.from<change.to&&range.to>change.from||
      change.from===change.to&&range.from<change.from&&change.from<range.to))return [];
    return [{...range,from:mapping.mapPos(range.from,1),to:mapping.mapPos(range.to,-1)}];
  });
  const proposed=previewSource(viewState,changed,edit.proposedSemantic??(edit.created?movedRanges(edit,all):retained));
  let shift=0;
  for (const [i,change] of edit.changes.entries()) {
    const insertedFrom=change.from+shift,insertedTo=insertedFrom+insertions[i].length;
    shift+=insertions[i].length-(change.to-change.from);
    const row = parent.appendChild(document.createElement("div"));
    row.className = edit.created ? "sp-rename-change sp-rename-change--created" : "sp-rename-change";
    if(navigate&&!edit.created){
      row.tabIndex=0;
      row.setAttribute("role","button");
      row.addEventListener("dblclick",()=>navigate(edit,change.from));
      row.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();navigate(edit,change.from);}});
    }
    const state = edit.view.state;
    const valid = !!source || state.doc === edit.doc;
    function append(parent: HTMLElement, from: number, to: number, next: boolean) {
      if(next)parent.append(sourceFragment(state,from,to,proposed));
      else if(valid)parent.append(sourceFragment(state,from,to,source));
      else parent.append(document.createTextNode(edit.doc.sliceString(from,to)));
    }
    const originalLine=edit.doc.lineAt(change.from);
    // A standalone insertion or deletion at a line boundary needs the
    // preceding line too: a lone closing brace does not identify a target.
    const precedingContext=!edit.created&&change.from===originalLine.from&&originalLine.number>1&&
      (change.insert.includes("\n")||change.to>originalLine.to);
    const render = (replacement: string, added: boolean) => {
      const content = row.appendChild(document.createElement("div"));
      content.className = "sp-rename-diff-line";
      const documentText=added?changed:edit.doc;
      const from=added?insertedFrom:change.from,to=added?insertedTo:change.to;
      // Show the actual enclosing lines even for a multiline insertion or
      // removal. The added side uses the proposed document's own line numbers.
      const editedLine=documentText.lineAt(from),last=documentText.lineAt(to);
      const first=precedingContext&&editedLine.number>1?documentText.line(editedLine.number-1):editedLine;
      const location = content.appendChild(document.createElement("span"));
      location.className = "sp-rename-diff-number";
      location.textContent=Array.from({length:last.number-first.number+1},(_,i)=>
        (first.number+i===editedLine.number?added?"+ ":"− ":"  ")+(first.number+i)).join("\n");
      const code = content.appendChild(document.createElement("code"));
      const tokens = code.appendChild(document.createElement("span"));
      tokens.className = "sp-rename-code-theme " + edit.view.themeClasses;
      append(tokens,first.from,from,added);
      const marked = tokens.appendChild(document.createElement(added ? "ins" : "del"));
      if (!added) append(marked,from,to,false);
      else {
        const role=edit.proposedSemantic===undefined&&valid&&renamedSymbolClass(state,change.from,change.to,source);
        if (role) { const token=marked.appendChild(document.createElement("span"));token.className=role;token.textContent=replacement; }
        else append(marked,from,to,true);
      }
      append(tokens,to,last.to,added);
    };
    if(!edit.created)render(edit.doc.sliceString(change.from, change.to), false);
    render(change.insert, true);
  }
}

/** Update all file groups in this preview, never in another dock or prompt. */
export function setRenamePreviewExpanded(panel: ParentNode, expanded: boolean): void {
  for (const group of panel.querySelectorAll<HTMLDetailsElement>("details.sp-rename-file-group")) group.open = expanded;
}

/** Group large changes by file, render each changed file's diff only when
 * expanded. The Apply action still commits the whole validated edit. */
export function renamePreview(edits: readonly RenameDocumentEdit[], active: EditorView, navigate?: (edit: RenameDocumentEdit, from: number) => void, showControls = true): HTMLElement {
  const panel = document.createElement("div");
  panel.className="sp-rename-preview-container";
  const items = [...edits].sort((a,b) => Number(b.view === active) - Number(a.view === active) || a.uri.localeCompare(b.uri));
  const paths = items.map(edit => (pathFromUri(edit.uri) ?? edit.uri).replace(/\\/g,"/").split("/"));
  let common = 0;
  while (paths.every(path => common < path.length - 1 && path[common] === paths[0][common])) common++;
  if (items.length > 1 && showControls) {
    const controls = panel.appendChild(document.createElement("div"));
    controls.className = "sp-rename-preview-controls";
    for (const [label,open] of [[t("Expand all"),true],[t("Collapse all"),false]] as const) {
      const button = controls.appendChild(document.createElement("button"));
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click",()=>setRenamePreviewExpanded(panel,open));
    }
  }
  const list=panel.appendChild(document.createElement("div"));
  list.className="sp-rename-file-list";
  list.tabIndex=0;
  list.setAttribute("role","region");
  list.setAttribute("aria-label",t("Preview changes"));
  list.addEventListener("wheel",event=>event.stopPropagation());
  for (const [index, edit] of items.entries()) {
    const section = list.appendChild(document.createElement("details"));
    section.className = "sp-rename-file-group";
    const summary = section.appendChild(document.createElement("summary"));
    summary.className = "sp-rename-file";
    const name = summary.appendChild(document.createElement("span"));
    name.textContent = paths[index].slice(common).join("/");
    name.title = paths[index].join("/");
    const count = summary.appendChild(document.createElement("span"));
    count.className = "sp-rename-file-count";
    count.textContent = String(edit.changes.length);
    if(edit.disk){const badge=summary.appendChild(document.createElement("span"));badge.className="sp-rename-file-storage";badge.textContent=t(edit.created?"New File":"On disk");}
    let rendered = false;
    const reveal = () => {
      if (!section.open || rendered) return;
      rendered = true;
      renderChanges(edit,section,edits,navigate);
    };
    section.addEventListener("toggle",reveal);
    section.open = index === 0 || edit.created === true;
    reveal();
  }
  return panel;
}
