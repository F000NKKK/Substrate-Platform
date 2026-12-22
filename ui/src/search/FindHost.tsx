import { useEffect, useRef } from "react";
import { useKeybinding } from "../infra/keys/keys";
import { useShell } from "../shell/ShellContext";
import { clearFindResults, markFindResultsStale, refreshFindResults, useFindResults } from "./findStore";
import { useIdeHost } from "../infra/host/ideHost";
import { useFilesChanged, useWatchedFolders } from "../infra/host/watchedFolders";
import { getEditorView } from "../widgets/Editor/registry/editorRegistry";
import { FIND_RESULTS_PANEL, FIND_IN_FILES_PANEL, FIND_MODE, openFindInFiles, useFindRequest } from "./findUi";

/**
 * Find in Files (Ctrl+Shift+F) and Replace in Files (Ctrl+Shift+H): their
 * keybindings, and bringing up the Find and Replace tool window (floating
 * at first, dockable like any other).
 */
export function FindHost() {
  const request = useFindRequest();
  const shell = useShell();
  const {root,documents}=useIdeHost();
  const snapshots=documents.filter(doc=>doc.textLoaded).map(doc=>({path:doc.path,text:getEditorView(doc.path)?.state.doc.toString()??doc.content})).sort((a,b)=>a.path.localeCompare(b.path));
  const live=useRef({root,documents:snapshots});
  const old=useRef(live.current);
  live.current={root,documents:snapshots};
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const changed=()=>{
    markFindResultsStale();
    clearTimeout(timer.current);
    timer.current=setTimeout(()=>{ const current=live.current; refreshFindResults(current.root,current.documents); },380);
  };
  useWatchedFolders("find-results",root?[root]:[]);
  useFilesChanged(paths=>{
    if(root && paths.some(path=>within(root,path)))changed();
  });
  useEffect(()=>{
    const before=old.current, now=live.current;
    old.current=now;
    if(before.root!==now.root) {clearTimeout(timer.current);clearFindResults();return;}
    if(before.documents.length!==now.documents.length||now.documents.some((doc,i)=>doc.path!==before.documents[i].path||doc.text!==before.documents[i].text))changed();
  },[root,documents]);
  useEffect(()=>()=>clearTimeout(timer.current),[]);

  const referenceRequest = useFindResults().references?.id;
  useKeybinding("Ctrl+Shift+F", () => openFindInFiles(FIND_MODE.find), { id: "edit.findInFiles" });
  useKeybinding("Ctrl+Shift+H", () => openFindInFiles(FIND_MODE.replace), { id: "edit.replaceInFiles" });

  useEffect(() => {
    if (request) shell.showToolWindow(FIND_IN_FILES_PANEL);
    // Only on a new request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.seq]);

  useEffect(() => {
    if (referenceRequest !== undefined) shell.showToolWindow(FIND_RESULTS_PANEL);
    // Only on a new semantic search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [referenceRequest]);

  return null;
}

function within(root:string,path:string):boolean{
  const windows=/^[A-Za-z]:[\\/]/.test(root);
  const norm=(value:string)=>windows?value.replace(/\\/g,"/").toLowerCase():value;
  const base=norm(root).replace(/\/$/,""),target=norm(path);
  return target===base||target.startsWith(base+"/");
}
