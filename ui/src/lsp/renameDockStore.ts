import { useSyncExternalStore } from "react";
import type { EditorView } from "@codemirror/view";
import { errorText } from "../infra/i18n";
import { t } from "../infra/i18n/i18n";
import { unchanged, type RenameDocumentEdit } from "./rename";

export const RENAME_PREVIEW_PANEL = "renamePreview";

export interface DockRenameRequest {
  readonly view: EditorView;
  readonly placeholder: string;
  current(): boolean;
  request(name: string): Promise<readonly RenameDocumentEdit[] | null>;
}

interface DockRenameState {
  readonly id: number;
  readonly request: DockRenameRequest | null;
  readonly name: string;
  readonly pending: boolean;
  readonly edits: readonly RenameDocumentEdit[] | null;
  readonly message: string;
}

const empty: DockRenameState = {id:0,request:null,name:"",pending:false,edits:null,message:""};
let state=empty, hosts=0, sequence=0;
const listeners=new Set<()=>void>();
function set(next:DockRenameState) { state=next; listeners.forEach(listener=>listener()); }
export function getDockRename(){return state;}
export function useDockRename(){
  return useSyncExternalStore(listener=>{listeners.add(listener);return()=>listeners.delete(listener);},getDockRename);
}

export function registerRenameDock():()=>void {
  hosts++;
  let active=true;
  return ()=>{if(active){active=false;hosts--;if(!hosts) cancelDockRename();}};
}

export function openDockRename(request:DockRenameRequest):boolean {
  if(!hosts)return false;
  sequence++;
  set({...empty,id:sequence,request,name:request.placeholder});
  return true;
}

export function setDockRenameName(name:string) {
  if(!state.request)return;
  sequence++;
  set({...state,name,edits:null,pending:false,message:""});
}

export function cancelDockRename() {
  sequence++;
  set({...empty,id:state.id});
}

export async function previewDockRename():Promise<void> {
  const snapshot=state, request=snapshot.request;
  if(!request||snapshot.pending||!snapshot.name||snapshot.name===request.placeholder)return;
  const token=++sequence;
  set({...snapshot,pending:true,edits:null,message:t("Checking rename…")});
  try {
    if(!request.current())throw new Error(t("Source changed; repeat the rename."));
    const edits=await request.request(snapshot.name);
    if(token!==sequence)return;
    if(!request.current())throw new Error(t("Source changed; repeat the rename."));
    if(!edits?.length)throw new Error(t("The language server did not return rename edits."));
    set({...state,pending:false,edits,message:""});
  }catch(error){
    if(token===sequence)set({...state,pending:false,edits:null,message:errorText(error)});
  }
}

export function applyDockRename():boolean {
  const {request,edits}=state;
  if(!request||!edits||state.pending)return false;
  if(!request.current()||edits.some(edit=>!unchanged(edit))){
    set({...state,edits:null,message:t("Source changed; repeat the rename.")});
    return false;
  }
  for(const edit of edits)edit.view.dispatch({changes:edit.changes,userEvent:"input.rename"});
  sequence++;
  set({...empty,id:state.id,message:t("Rename applied.")});
  return true;
}
