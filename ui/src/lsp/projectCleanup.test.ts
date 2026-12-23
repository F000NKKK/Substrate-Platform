import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { lspExtension } from "./lspExtension";
import { lspSession,stopLspSessions } from "./lspSession";
import { prepareWorkspaceCleanup } from "./projectCleanup";
import { applyRenamePlan } from "./renameApply";
import { registerEditorView } from "../widgets/Editor/registry/editorRegistry";
import type { LanguageInfo,LspHost } from "./lspHost";
import { uriFromPath } from "./uri";

const language:LanguageInfo={id:"test",extensions:["ys"],fileNames:[],hasServer:true};
const root="/workspace",first=root+"/first.ys",second=root+"/second.ys";
const original="using Unused;\nclass A {}\n";
const formatting="using Unused;\nclass A { }\n";
const expected="class A { }\n";
const range=(line:number,character:number,endLine:number,endCharacter:number)=>({start:{line,character},end:{line:endLine,character:endCharacter}});

function host(){
  const files=new Map([[first,original],[second,original]]),calls:string[]=[];
  const snapshots=new Map<string,string>();
  const transport:LspHost={
    languages:async()=>[language],start:vi.fn(async()=>({documentFormattingProvider:true,codeActionProvider:{codeActionKinds:["source.organizeImports"]}})),
    request:async<T>(_root:string,_language:string,method:string,params:unknown)=>{
      calls.push(method);
      const {textDocument}=params as {textDocument:{uri:string}};
      if(method==="textDocument/codeAction")return [{title:"Remove unused imports",kind:"source.organizeImports",edit:{changes:{[textDocument.uri]:[{range:range(0,0,1,0),newText:""}]}}}] as T;
      if(method==="textDocument/formatting")return [{range:range(0,0,2,0),newText:snapshots.get(first)?.includes("class B")&&textDocument.uri===uriFromPath(first)?formatting.replace("class A","class B"):formatting}] as T;
      return null as T;
    },
    notify:async()=>{},didOpen:async(_r,_l,path,_v,text)=>{calls.push("open:"+path);snapshots.set(path,text);},
    didChange:async(_r,_l,path,_v,text)=>{snapshots.set(path,text);},
    didSave:async()=>{},didClose:async(_r,_l,path)=>{calls.push("close:"+path);snapshots.delete(path);},
    stop:async()=>{},onNotification:async()=>()=>{},onOutput:async()=>()=>{},
    workspaceText:()=>({read:async path=>files.get(path)!,replace:async replacements=>{
      for(const file of replacements)if(files.get(file.path)!==file.expected)throw Error("stale disk");
      for(const file of replacements)files.set(file.path,file.replacement);
    }}),
  };
  return {transport,files,calls,snapshots};
}
afterEach(async()=>{await stopLspSessions();});
describe("project code cleanup",()=>{
  it("uses one server and closed-file protocol overlays, combines source cleanup with full-document formatting, applies only after review",async()=>{
    const {transport,files,calls}=host(),anchor=new EditorView();
    try{
      const edits=await prepareWorkspaceCleanup(transport,root,[language],[first,second,first],anchor,()=>true);
      expect(transport.start).toHaveBeenCalledTimes(1);
      expect(calls.slice(0,2)).toEqual(["open:"+first,"open:"+second]);
      expect(calls.filter(call=>call.startsWith("close:"))).toHaveLength(2);
      expect(files.get(first)).toBe(original);
      expect(edits.map(edit=>edit.uri)).toEqual([uriFromPath(first),uriFromPath(second)]);
      await applyRenamePlan(edits,()=>true);
      expect([...files.values()]).toEqual([expected,expected]);
    }finally{anchor.destroy();}
  });
  it("reads unsaved live buffer and applies to buffer without saving it; refuses stale closed file atomically",async()=>{
    const {transport,files,snapshots}=host(),anchor=new EditorView();
    const view=new EditorView({parent:document.body,state:EditorState.create({doc:original,extensions:lspExtension(lspSession(transport,root,language.id),first)})});
    const unregister=registerEditorView(first,view);
    try{
      view.dispatch({changes:{from:original.indexOf("A"),to:original.indexOf("A")+1,insert:"B"}});
      const edits=await prepareWorkspaceCleanup(transport,root,[language],[first,second],anchor,()=>true);
      expect(snapshots.get(first)).toContain("class B");
      files.set(second,"externally changed");
      await expect(applyRenamePlan(edits,()=>true)).rejects.toThrow("stale disk");
      expect(view.state.doc.toString()).toContain("class B");
      expect(files.get(first)).toBe(original);
      files.set(second,original);
      await applyRenamePlan(edits,()=>true);
      expect(view.state.doc.toString()).toBe(expected.replace("class A","class B"));
      expect(files.get(first)).toBe(original);
    }finally{unregister();view.destroy();anchor.destroy();}
  });
});
