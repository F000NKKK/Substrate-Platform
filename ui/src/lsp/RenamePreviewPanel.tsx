import { useEffect, useLayoutEffect, useRef } from "react";
import { useShell } from "../shell/ShellContext";
import { useT } from "../infra/i18n";
import { TextField } from "../widgets/TextField";
import { Button } from "../widgets/Button";
import { ToolbarLabel } from "../widgets/Toolbar";
import { openFile } from "../documents/fileOpenBus";
import { pathFromUri } from "./uri";
import { renamePreview,setRenamePreviewExpanded } from "./renamePreview";
import {
  RENAME_PREVIEW_PANEL,applyDockRename,cancelDockRename,previewDockRename,
  registerRenameDock,setDockRenameName,useDockRename,
} from "./renameDockStore";
import "./lsp.css";

/** Presentation bridge like FindHost. The product declares a normal panel
 * and mounts this host; no language handlers or portal windows are needed. */
export function RenameHost() {
  const shell=useShell(),rename=useDockRename();
  const available=shell.toolWindows.some(window=>window.id===RENAME_PREVIEW_PANEL);
  useEffect(()=>available?registerRenameDock():undefined,[available]);
  useEffect(()=>{
    if(available&&rename.request)shell.showToolWindow(RENAME_PREVIEW_PANEL);
    // Reopen only on a new rename, not when the panel is explicitly hidden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[rename.id,available]);
  return null;
}

/** A regular dock tool window with the same validated plan as inline rename. */
export function RenamePreviewPanel() {
  const t=useT(), rename=useDockRename(), body=useRef<HTMLDivElement>(null), input=useRef<HTMLInputElement>(null);
  const request=rename.request, edits=rename.edits;
  useEffect(()=>{ if(request){input.current?.focus();input.current?.select();} },[rename.id,request]);
  useLayoutEffect(()=>{
    const target=body.current;
    if(!target||!request||!edits)return;
    target.replaceChildren(renamePreview(edits,request.view,(edit,from)=>{
      const path=pathFromUri(edit.uri);
      if(!path)return;
      const line=edit.doc.lineAt(from);
      openFile({path,line:line.number,column:from-line.from+1});
    },false,request.groupPreviewLines===true));
    return()=>target.replaceChildren();
  },[edits,request,t]);
  const count=edits?.reduce((sum,edit)=>sum+edit.changes.length,0);
  return <section className="sp-rename-dock">
    {request&&<form className="sp-rename-dock-form" onSubmit={event=>{
      event.preventDefault();
      if(edits)void applyDockRename();else void previewDockRename();
    }} onKeyDown={event=>{if(event.key==="Escape"){event.preventDefault();cancelDockRename();}}}>
      {request.fixedName!==undefined
        ? <span className="sp-rename-file-move" title={(request.caption??request.placeholder)+" → "+request.fixedName}>
            <span>{request.caption??request.placeholder}</span><span aria-hidden="true">→</span><strong>{request.fixedName}</strong>
          </span>
        : <><label htmlFor="sp-dock-rename-input">{t("New name")}</label>
            <TextField id="sp-dock-rename-input" ref={input} value={rename.name} disabled={rename.pending}
              onChange={event=>setDockRenameName(event.target.value)} /></>}
      <div className="sp-rename-dock-actions">
        {edits&&<ToolbarLabel>{t("Edits: {count} · Files: {files}",{count:count??0,files:edits.length})}{edits.some(edit=>edit.disk&&!edit.created)&&" · "+t("On disk: {files}",{files:edits.filter(edit=>edit.disk&&!edit.created).length})}</ToolbarLabel>}
        {edits && edits.length > 1 && <>
          <Button type="button" variant="subtle" onClick={()=>body.current&&setRenamePreviewExpanded(body.current,true)}>{t("Expand all")}</Button>
          <Button type="button" variant="subtle" onClick={()=>body.current&&setRenamePreviewExpanded(body.current,false)}>{t("Collapse all")}</Button>
        </>}
        <Button type="submit" variant="subtle" disabled={rename.pending||!rename.name||rename.name===request.placeholder}>{edits?t("Apply"):t("Preview")}</Button>
        <Button type="button" variant="subtle" disabled={rename.pending&&!!edits} onClick={cancelDockRename}>{t("Cancel")}</Button>
      </div>
    </form>}
    {rename.message&&<div className="sp-rename-dock-message" role="status">{rename.message}</div>}
    {!request&&!rename.message&&<div className="sp-rename-dock-message">{t("Choose a symbol and press F2 to preview a rename.")}</div>}
    <div ref={body} className="sp-rename-dock-results" />
  </section>;
}
