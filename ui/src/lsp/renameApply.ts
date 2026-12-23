import { refinedSourceChanges } from "./sourceEdits";
import type { Transaction } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { t } from "../infra/i18n/i18n";
import { getEditorView } from "../widgets/Editor/registry/editorRegistry";
import { diskReplacement, unchanged, type RenameDocumentEdit, type TextBatchFile, type WorkspaceTextHost } from "./rename";

/** Commit reviewed disk snapshots first. If an editor disappears or
 * changes during the disk call, revert the
 * disk batch with the same compare-and-replace guarantee. Never save an open
 * editor's unsaved contents to disk. */
export async function applyRenamePlan(edits:readonly RenameDocumentEdit[],current:()=>boolean,commitFileMove?:()=>Promise<void>):Promise<void>{
  if(edits.some(edit=>edit.created))throw new Error(t("Rename contains unsupported or stale file changes."));
  // Navigation from the preview may open a previously closed file. If
  // its text still equals the reviewed snapshot, route its edits into that
  // buffer instead of writing underneath the editor.
  const resolved=edits.map(edit=>{
    if(!edit.disk)return edit;
    const opened=getEditorView(edit.disk.path);
    if(!opened)return edit;
    if(opened.state.doc.toString()!==edit.doc.toString()||opened.state.readOnly)throw new Error(t("Source changed; repeat the rename."));
    return {...edit,view:opened,doc:opened.state.doc,disk:undefined};
  });
  const open=resolved.filter(edit=>!edit.disk), closed=resolved.filter(edit=>!!edit.disk);
  const valid=()=>current()&&open.every(unchanged)&&closed.every(edit=>!getEditorView(edit.disk!.path));
  const stale=()=>new Error(t("Source changed; repeat the rename."));
  if(!valid())throw stale();
  let workspace:WorkspaceTextHost|undefined;
  const replacements:TextBatchFile[]=[];
  for(const edit of closed){
    if(workspace&&workspace!==edit.disk!.host)throw new Error(t("Rename contains unsupported or stale file changes."));
    workspace=edit.disk!.host;
    replacements.push(diskReplacement(edit)!);
  }
  const applied:{view:EditorView;transaction:Transaction}[]=[];
  let diskWritten=false;
  try{
    if(workspace){
      if(!valid())throw stale();
      await workspace.replace(replacements);
      diskWritten=true;
      if(!valid())throw stale();
    }
    for(const edit of open){
      if(!unchanged(edit))throw stale();
      const changes=refinedSourceChanges(edit.view.state,edit.changes);
      const scroll=edit.view.scrollSnapshot().map(changes);
      const transaction=edit.view.state.update({changes,effects:scroll?[scroll]:[],userEvent:"input.rename",filter:false});
      edit.view.dispatch(transaction);
      applied.push({view:edit.view,transaction});
    }
    // A caller-supplied physical move must either succeed completely or
    // throw without changing paths. Roll back the preceding text edits
    // if the move cannot be committed (e.g. the destination already exists).
    await commitFileMove?.();
  }catch(error){
    let recoveryRequired=false;
    for(const {view,transaction} of applied.reverse()){
      if(view.state.doc===transaction.newDoc)view.dispatch({changes:transaction.changes.invert(transaction.startState.doc),userEvent:"input.rename.rollback",filter:false});
      else recoveryRequired=true;
    }
    if(diskWritten&&workspace){
      try{await workspace.replace(replacements.map(file=>({path:file.path,expected:file.replacement,replacement:file.expected})));}
      catch(rollback){throw new Error(t("Rename failed; recovery required: {error}",{error:String(rollback)}));}
    }
    if(recoveryRequired)throw new Error(t("Rename failed; recovery required: {error}",{error:String(error)}));
    throw error;
  }
}
