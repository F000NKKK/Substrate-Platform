import { useSyncExternalStore } from "react";
import type { EditorView } from "@codemirror/view";
import { errorText } from "../infra/i18n";
import { t } from "../infra/i18n/i18n";
import type { RenameDocumentEdit } from "./rename";
import { applyRenamePlan } from "./renameApply";

export const RENAME_PREVIEW_PANEL = "renamePreview";

export interface DockRenameRequest {
  readonly view: EditorView;
  readonly placeholder: string;
  readonly fixedName?: string;
  readonly caption?: string;
  readonly emptyMessage?: string;
  /** Adjacent changes are shown as complete before/after hunks. */
  readonly groupPreviewLines?: boolean;
  /** A file operation supplies the commit step after reviewed text edits. */
  apply?(edits: readonly RenameDocumentEdit[]): Promise<void>;
  onFinish?(applied: boolean): void;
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
  if(state.pending&&state.edits)return request.onFinish===undefined;
  cancelDockRename();
  sequence++;
  set({...empty,id:sequence,request,name:request.fixedName??request.placeholder});
  return true;
}

export function setDockRenameName(name:string) {
  if(!state.request||state.request.fixedName!==undefined||(state.pending&&state.edits))return;
  sequence++;
  set({...state,name,edits:null,pending:false,message:""});
}

export function cancelDockRename() {
  if(state.pending&&state.edits)return;
  const request=state.request;
  sequence++;
  set({...empty,id:state.id});
  request?.onFinish?.(false);
}

export async function previewDockRename():Promise<void> {
  const snapshot=state, request=snapshot.request;
  if(!request||snapshot.pending||!snapshot.name||snapshot.name===request.placeholder)return;
  const token=++sequence;
  set({...snapshot,pending:true,edits:null,message:t(request.caption?"Checking changes…":"Checking rename…")});
  try {
    if(!request.current())throw new Error(t("Source changed; repeat the rename."));
    const edits=await request.request(snapshot.name);
    if(token!==sequence)return;
    if(!request.current())throw new Error(t("Source changed; repeat the rename."));
    if(!edits?.length){
      if(request.emptyMessage){set({...empty,id:state.id,message:request.emptyMessage});request.onFinish?.(false);return;}
      throw new Error(t("The language server did not return rename edits."));
    }
    set({...state,pending:false,edits,message:""});
  }catch(error){
    if(token===sequence)set({...state,pending:false,edits:null,message:errorText(error)});
  }
}

export async function applyDockRename():Promise<boolean> {
  const {request,edits}=state;
  if(!request||!edits||state.pending)return false;
  set({...state,pending:true,message:t(request.caption?"Applying changes…":"Applying rename…")});
  try{
    if(request.apply)await request.apply(edits);
    else await applyRenamePlan(edits,request.current);
    sequence++;
    set({...empty,id:state.id,message:t(request.caption?"Changes applied · Edits: {count} · Files: {files}":"Rename applied · Edits: {count} · Files: {files}",{count:edits.reduce((sum,edit)=>sum+edit.changes.length,0),files:edits.length})});
    request.onFinish?.(true);
    return true;
  }catch(error){
    set({...state,pending:false,edits:null,message:errorText(error)});
    return false;
  }
}
