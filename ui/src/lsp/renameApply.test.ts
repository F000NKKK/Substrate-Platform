import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { expect,it } from "vitest";
import { registerEditorView } from "../widgets/Editor/registry/editorRegistry";
import { applyRenamePlan } from "./renameApply";
import { diskRenameBuffer, diskReplacement, type RenameDocumentEdit, type TextBatchFile, type WorkspaceTextHost } from "./rename";
import { uriFromPath } from "./uri";

const path="/work/closed.rs";
function view(text:string){return new EditorView({parent:document.body.appendChild(document.createElement("div")),state:EditorState.create({doc:text})});}
function memoryHost(raw:string, onReplace?: (calls:number)=>void){
  const files=new Map([[path,raw],["/work/main.rs","original on disk"]]);
  let calls=0;
  const host:WorkspaceTextHost={
    async read(path){return files.get(path)!;},
    async replace(items:readonly TextBatchFile[]){
      if(items.some(i=>files.get(i.path)!==i.expected))throw Error("stale disk");
      for(const i of items)files.set(i.path,i.replacement);
      calls++;onReplace?.(calls);
    },
  };
  return {host,files,calls:()=>calls};
}
function plans(editor:EditorView,raw:string,host:WorkspaceTextHost):RenameDocumentEdit[]{
  const disk=diskRenameBuffer(editor,path,raw,host,1);
  return [
    {view:editor,doc:editor.state.doc,version:1,uri:uriFromPath("/work/main.rs"),changes:[{from:0,to:5,insert:"amount"}]},
    {...disk,uri:uriFromPath(path),changes:[{from:2,to:7,insert:"amount"}]},
  ];
}

it("preserves closed-file CRLF and does not save the modified open buffer",async()=>{
  const editor=view("count unsaved"),raw="x\r\ncount\r\n", memory=memoryHost(raw);
  try{
    const edits=plans(editor,raw,memory.host);
    expect(diskReplacement(edits[1])).toEqual({path,expected:raw,replacement:"x\r\namount\r\n"});
    await applyRenamePlan(edits,()=>true);
    expect(memory.files.get(path)).toBe("x\r\namount\r\n");
    expect(memory.files.get("/work/main.rs")).toBe("original on disk");
    expect(editor.state.doc.toString()).toBe("amount unsaved");
  }finally{editor.destroy();}
});

it("rolls disk changes back if an open buffer changes while the disk batch runs",async()=>{
  const editor=view("count unsaved"),raw="x\r\ncount\r\n", memory=memoryHost(raw,calls=>{
    if(calls===1)editor.dispatch({changes:{from:0,to:0,insert:"!"}});
  });
  const doc=editor.state.doc;
  try{
    await expect(applyRenamePlan(plans(editor,raw,memory.host),()=>editor.state.doc===doc)).rejects.toThrow();
    expect(memory.calls()).toBe(2);
    expect(memory.files.get(path)).toBe(raw);
    expect(editor.state.doc.toString()).toBe("!count unsaved");
  }finally{editor.destroy();}
});

it("navigation that opens a reviewed file applies to its buffer instead of writing underneath the editor",async()=>{
  const editor=view("count unsaved"),opened=view("x\ncount\n"),raw="x\r\ncount\r\n",memory=memoryHost(raw);
  const remove=registerEditorView(path,opened);
  try{
    await applyRenamePlan(plans(editor,raw,memory.host),()=>true);
    expect(memory.calls()).toBe(0);
    expect(memory.files.get(path)).toBe(raw);
    expect(opened.state.doc.toString()).toBe("x\namount\n");
  }finally{remove();opened.destroy();editor.destroy();}
});

it("rolls back both disk and unsaved editor edits when the file move fails",async()=>{
  const editor=view("count unsaved"),raw="x\r\ncount\r\n",memory=memoryHost(raw);
  try{
    await expect(applyRenamePlan(plans(editor,raw,memory.host),()=>true,async()=>{
      expect(editor.state.doc.toString()).toBe("amount unsaved");
      expect(memory.files.get(path)).toBe("x\r\namount\r\n");
      throw Error("destination already exists");
    })).rejects.toThrow("destination already exists");
    expect(editor.state.doc.toString()).toBe("count unsaved");
    expect(memory.files.get(path)).toBe(raw);
    expect(memory.calls()).toBe(2);
  }finally{editor.destroy();}
});

it("commits the physical move only after every text modification succeeds",async()=>{
  const editor=view("count unsaved"),raw="x\r\ncount\r\n",memory=memoryHost(raw);
  try{
    let moved=false;
    await applyRenamePlan(plans(editor,raw,memory.host),()=>true,async()=>{
      expect(editor.state.doc.toString()).toBe("amount unsaved");
      expect(memory.files.get(path)).toBe("x\r\namount\r\n");
      moved=true;
    });
    expect(moved).toBe(true);
    expect(memory.calls()).toBe(1);
  }finally{editor.destroy();}
});
