import { t } from "../infra/i18n/i18n";
import { errorText } from "../infra/i18n";
import { reportError } from "../output/reportError";
import { prepareSessionFileRename } from "./lspExtension";
import { fileMoveWithinWorkspace,type FileMove } from "./fileOperations";
import { applyRenamePlan } from "./renameApply";
import { openDockRename,previewDockRename } from "./renameDockStore";

/** A project file move uses the same dock preview as semantic rename.
 * The product implements only the exclusive filesystem move, with a
 * contract that rejection leaves both paths unchanged. */
export async function renameProjectEntry(root:string,move:FileMove,perform:()=>Promise<void>):Promise<boolean>{
  if(!fileMoveWithinWorkspace(root,move))throw new Error(t("Rename contains unsupported or stale file changes."));
  const prepared=await prepareSessionFileRename(root,move);
  const notify=async()=>{
    try{await prepared.notifyRenamed();}
    catch(error){reportError(errorText(error));}
  };
  if(!prepared.edits.length){
    if(!prepared.current())throw new Error(t("Source changed; repeat the rename."));
    await perform();
    await notify();
    return true;
  }
  const view=prepared.view;
  if(!view)throw new Error(t("Rename contains unsupported or stale file changes."));
  const base=root.replace(/\\/g,"/").replace(/\/$/,"");
  const relative=(path:string)=>path.replace(/\\/g,"/").slice(base.length+1);
  return new Promise<boolean>((resolve,reject)=>{
    const opened=openDockRename({
      view,placeholder:relative(move.from),fixedName:relative(move.to),current:prepared.current,
      request:async()=>prepared.edits,
      async apply(edits){
        await applyRenamePlan(edits,prepared.current,perform);
        await notify();
      },
      onFinish:resolve,
    });
    if(!opened){reject(new Error(t("Rename contains unsupported or stale file changes.")));return;}
    void previewDockRename();
  });
}
