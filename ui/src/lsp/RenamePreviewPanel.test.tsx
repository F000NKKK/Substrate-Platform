import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { rust } from "@codemirror/lang-rust";
import { defaultHighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { diskRenameBuffer } from "./rename";
import { renamePreview } from "./renamePreview";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { expect,it } from "vitest";
import { PlatformShell } from "../shell/PlatformShell";
import { RenameHost,RenamePreviewPanel } from "./RenamePreviewPanel";
import { RENAME_PREVIEW_PANEL,openDockRename,setDockRenameName,previewDockRename } from "./renameDockStore";
import { uriFromPath } from "./uri";

it("opens a real pinned dock panel, previews, then applies even after hiding and showing its layout",async()=>{
  (globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
  const container=document.body.appendChild(document.createElement("div"));
  const editorParent=document.body.appendChild(document.createElement("div"));
  const editor=new EditorView({parent:editorParent,state:EditorState.create({doc:"count()"})});
  const doc=editor.state.doc;
  const root=createRoot(container);
  await act(async()=>root.render(createElement(PlatformShell,{
    main:{id:"main",title:"Editor",component:()=>null},
    toolWindows:{bottom:[{id:RENAME_PREVIEW_PANEL,title:"Rename Preview",component:RenamePreviewPanel}]},
    menu:createElement(RenameHost),
  })));
  try{
    await act(async()=>{
      expect(openDockRename({view:editor,placeholder:"count",current:()=>editor.state.doc===doc,request:async name=>[{view:editor,doc,version:1,uri:uriFromPath("/work/main.rs"),changes:[{from:0,to:5,insert:name}]}]})).toBe(true);
      setDockRenameName("amount");
      await previewDockRename();
    });
    const panel=container.querySelector(".sp-panel-surface")!;
    expect(panel).not.toBeNull();
    expect(panel.querySelector(".sp-panel-surface-title")?.textContent).toBe("Rename Preview");
    expect(panel.querySelector(".sp-rename-file-count")?.textContent).toBe("1");
    expect(editor.state.doc.toString()).toBe("count()");
    expect(panel.closest(".sp-shell-bottom-inset")).not.toBeNull();
    const pin=panel.querySelector<HTMLButtonElement>('[title="Auto Hide"]');
    expect(pin).not.toBeNull();
    // The shared layout owns pin/auto-hide; preview's state survives a dock toggle.
    await act(async()=>pin!.click());
    const strip=[...container.querySelectorAll<HTMLButtonElement>("button")].find(button=>button.textContent?.trim()==="Rename Preview" || button.title==="Rename Preview");
    expect(strip).toBeDefined();
    await act(async()=>strip!.click()); // hide flyout
    expect(container.querySelector(".sp-rename-file-count")).toBeNull();
    await act(async()=>strip!.click()); // reopen flyout
    expect(container.querySelector(".sp-rename-file-count")?.textContent).toBe("1");
    const repin=container.querySelector<HTMLButtonElement>('[title="Pin"]')!;
    await act(async()=>repin.click());
    expect(container.querySelector('[title="Auto Hide"]')).not.toBeNull();
    const apply=[...container.querySelectorAll<HTMLButtonElement>(".sp-rename-dock button")].find(button=>button.textContent==="Apply")!;
    await act(async()=>apply.click());
    expect(editor.state.doc.toString()).toBe("amount()");
  }finally{await act(async()=>root.unmount());editor.destroy();}
});

it("places expand and collapse in the dock header without a separate controls strip", async () => {
  (globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
  const container=document.body.appendChild(document.createElement("div"));
  const editor=new EditorView({parent:document.body.appendChild(document.createElement("div")),state:EditorState.create({doc:"Read()"} )});
  const doc=editor.state.doc, root=createRoot(container);
  await act(async()=>root.render(createElement(PlatformShell,{
    main:{id:"main",title:"Editor",component:()=>null},
    toolWindows:{right:[{id:RENAME_PREVIEW_PANEL,title:"Rename Preview",component:RenamePreviewPanel}]},
    menu:createElement(RenameHost),
  })));
  try {
    await act(async()=>{
      expect(openDockRename({view:editor,placeholder:"Read",current:()=>editor.state.doc===doc,
        request:async name=>["a.ys","b.ys"].map(path=>({view:editor,doc,version:1,uri:uriFromPath("/work/"+path),
          changes:[{from:0,to:4,insert:name}]}))})).toBe(true);
      setDockRenameName("Measure");
      await previewDockRename();
    });
    const panel=container.querySelector(".sp-rename-dock")!;
    expect(panel.querySelector(".sp-rename-preview-controls")).toBeNull();
    const actions=panel.querySelector(".sp-rename-dock-actions")!;
    const expand=[...actions.querySelectorAll("button")].find(button=>button.textContent==="Expand all")!;
    const collapse=[...actions.querySelectorAll("button")].find(button=>button.textContent==="Collapse all")!;
    const groups=[...panel.querySelectorAll<HTMLDetailsElement>(".sp-rename-file-group")];
    expect(groups.map(group=>group.open)).toEqual([true,false]);
    await act(async()=>expand.click());
    expect(groups.map(group=>group.open)).toEqual([true,true]);
    await act(async()=>collapse.click());
    expect(groups.map(group=>group.open)).toEqual([false,false]);
  } finally { await act(async()=>root.unmount());editor.destroy();container.remove(); }
});

it("shows new file contents immediately and lexically highlights proposed source",()=>{
  const editor=new EditorView({parent:document.body.appendChild(document.createElement("div")),state:EditorState.create({
    doc:"mod child { pub fn greet() -> u32 { 42 } }",
    extensions:[rust(),syntaxHighlighting(defaultHighlightStyle)],
  })});
  try {
    const host={read:async()=>"",replace:async()=>{}};
    const panel=renamePreview([
      {view:editor,doc:editor.state.doc,version:1,uri:uriFromPath("/work/main.rs"),changes:[{from:0,to:editor.state.doc.length,insert:"mod child;"}]},
      {...diskRenameBuffer(editor,"/work/child.rs","",host,1),uri:uriFromPath("/work/child.rs"),created:true,changes:[{from:0,to:0,insert:"pub fn greet() -> u32 { 42 }\n"}]},
    ],editor);
    const group=[...panel.querySelectorAll<HTMLDetailsElement>(".sp-rename-file-group")].find(node=>node.querySelector(".sp-rename-file-storage")?.textContent==="New File")!;
    expect(group.open).toBe(true);
    expect(group.querySelector("ins")?.textContent).toBe("pub fn greet() -> u32 { 42 }\n");
    expect(group.querySelector("ins span")).not.toBeNull();
    expect(group.querySelector("del")).toBeNull();
    expect(group.querySelector(".sp-rename-change--created")).not.toBeNull();
  }finally{editor.destroy();}
});
