import { spawn,type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdtemp,readFile,writeFile,mkdir,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath,URL as NodeURL } from "node:url";
import { expect,it,vi } from "vitest";
import { EditorState } from "@codemirror/state";
import { currentCompletions,acceptCompletion,selectedCompletion } from "@codemirror/autocomplete";
import { lspExtension } from "./lspExtension";
import { EditorView } from "@codemirror/view";
import { applyRenamePlan } from "./renameApply";
import { prepareWorkspaceCleanup } from "./projectCleanup";
import { lspSession,stopLspSessions } from "./lspSession";
import { uriFromPath } from "./uri";
import type { LanguageInfo,LspHost } from "./lspHost";
import { messages } from "../infra/host/host.generated";

/** Match the native host's bounded shutdown rather than deleting files during exit. */
async function within<T>(operation:Promise<T>,limit:number):Promise<T>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([operation,new Promise<never>((_,reject)=>{
    timer=setTimeout(()=>reject(Error("Language server shutdown timed out")),limit);
  })]);}finally{clearTimeout(timer);}
}

function stdio(executable:string,root:string,language:LanguageInfo,args:string[]=[]){
  let process:ChildProcessWithoutNullStreams|undefined,bytes=Buffer.alloc(0),sequence=0;
  let closed:Promise<void>|undefined,stopping:Promise<void>|undefined;
  const requests=new Map<number,{method:string;resolve:(value:unknown)=>void;reject:(reason:unknown)=>void}>();
  const send=(message:object)=>{
    const payload=Buffer.from(JSON.stringify({jsonrpc:"2.0",...message}));
    process!.stdin.write(Buffer.concat([Buffer.from(`Content-Length: ${payload.length}\r\n\r\n`),payload]));
  };
  const request=<T>(method:string,params:unknown):Promise<T>=>new Promise((resolve,reject)=>{
    const id=++sequence;
    requests.set(id,{method,resolve:resolve as (value:unknown)=>void,reject});
    send({id,method,params});
  });
  const notify=(method:string,params:unknown)=>send({method,params});
  const host:LspHost={
    languages:async()=>[language],
    start:async()=>{
      process=spawn(executable,args,{cwd:root});
      closed=new Promise(resolve=>process!.once("close",()=>resolve()));
      process.stderr.resume();
      process.on("exit",()=>{for(const pending of requests.values())pending.reject(Error("Server exited"));});
      process.stdout.on("data",chunk=>{
        bytes=Buffer.concat([bytes,chunk]);
        while(true){
          const end=bytes.indexOf("\r\n\r\n");if(end<0)return;
          const size=Number(/Content-Length:\s*(\d+)/i.exec(bytes.subarray(0,end).toString())?.[1]);
          if(!Number.isFinite(size)||bytes.length<end+4+size)return;
          const message=JSON.parse(bytes.subarray(end+4,end+4+size).toString());
          bytes=bytes.subarray(end+4+size);
          if(message.method&&message.id!==undefined){
            send({id:message.id,result:message.method==="workspace/configuration"?message.params.items.map(()=>null):null});
          }else if(message.id!==undefined){
            const pending=requests.get(message.id);requests.delete(message.id);
            if(message.error)pending?.reject({text:messages.lsp.error,args:{server:language.id,method:pending.method,error:message.error.message}});else pending?.resolve(message.result);
          }
        }
      });
      const initialized=await request<{capabilities:unknown}>("initialize",{processId:null,rootUri:uriFromPath(root),workspaceFolders:[{uri:uriFromPath(root),name:"fixture"}],capabilities:{workspace:{workspaceEdit:{documentChanges:true}},textDocument:{codeAction:{codeActionLiteralSupport:{codeActionKind:{valueSet:["source.organizeImports"]}}}}}});
      notify("initialized",{});return initialized.capabilities;
    },
    request:<T>(_r:string,_l:string,method:string,params:unknown)=>request<T>(method,params),
    notify:async(_r,_l,method,params)=>notify(method,params),
    didOpen:async(_r,_l,path,version,text)=>notify("textDocument/didOpen",{textDocument:{uri:uriFromPath(path),languageId:language.id,version,text}}),
    didChange:async(_r,_l,path,version,text)=>notify("textDocument/didChange",{textDocument:{uri:uriFromPath(path),version},contentChanges:[{text}]}),
    didSave:async()=>{},didClose:async(_r,_l,path)=>notify("textDocument/didClose",{textDocument:{uri:uriFromPath(path)}}),
    stop:()=>stopping??=(async()=>{
      const child=process;
      if(!child||!closed)return;
      if(child.exitCode===null&&child.signalCode===null){
        try{
          await within(request("shutdown",null),2000);
          if(child.exitCode===null&&child.signalCode===null){notify("exit",null);child.stdin.end();}
          await within(closed,500);
          return;
        }catch{
          if(child.exitCode===null&&child.signalCode===null)child.kill("SIGKILL");
        }
      }
      await within(closed,2000);
    })(),
    onNotification:async()=>()=>{},onOutput:async()=>()=>{},
    workspaceText:()=>({read:path=>readFile(path,"utf8"),replace:async replacements=>{
      for(const file of replacements)expect(await readFile(file.path,"utf8")).toBe(file.expected);
      for(const file of replacements)await writeFile(file.path,file.replacement);
    }}),
  };
  return host;
}

it("waits for the stdio server's final write before removing its workspace",async()=>{
  const root=await mkdtemp(join(tmpdir(),"shutdown-lsp-"));
  const language={id:"rust",extensions:["rs"],fileNames:[],hasServer:true};
  const executable=fileURLToPath(new NodeURL("./fixtures/shutdown-server.cjs",import.meta.url));
  const host=stdio(process.execPath,root,language,[executable]);
  try{
    await lspSession(host,root,language.id).start();
    await stopLspSessions(root);
    expect(await readFile(join(root,"shutdown-complete"),"utf8")).toBe("done");
  }finally{await stopLspSessions(root);await host.stop(root,language.id);await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
});

for(const [id,extension,executable,original] of [
  ["rust","rs",process.env.RUST_ANALYZER,"pub fn value()->i32{42}\n"],
  ["yog-script","ys",process.env.YOG_SCRIPT_ANALYZER,"using System;\npublic i32 Value(){return 42;}\n"],
] as const){
  it.skipIf(!executable)(`formats two real ${id} files using the actual stdio analyzer, without opening editors`,async()=>{
    const root=await mkdtemp(join(tmpdir(),"cleanup-lsp-")),anchor=new EditorView();
    const language={id,extensions:[extension],fileNames:[],hasServer:true};
    const host=stdio(executable!,root,language);
    try{
      await mkdir(join(root,"src"));
      if(id==="rust")await writeFile(join(root,"Cargo.toml"),'[package]\nname="cleanup-fixture"\nversion="0.1.0"\nedition="2024"\n');
      const paths=[join(root,"src",`lib.${extension}`),join(root,"src",`other.${extension}`)];
      await Promise.all(paths.map(path=>writeFile(path,original)));
      const edits=await prepareWorkspaceCleanup(host,root,[language],paths,anchor,()=>true);
      expect(edits.length).toBe(2);
      expect(await readFile(paths[0],"utf8")).toBe(original);
      await applyRenamePlan(edits,()=>true);
      const formatted=await Promise.all(paths.map(path=>readFile(path,"utf8")));
      expect(formatted[0]).not.toBe(original);expect(formatted[0]).toBe(formatted[1]);
      expect(formatted[0]).toContain("42");
      if(id==="yog-script")expect(formatted[0]).not.toContain("using System;");
    }finally{await stopLspSessions(root);anchor.destroy();await host.stop(root,language.id);await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
  },60_000);
}

it.skipIf(!process.env.RUST_ANALYZER)("keeps every real Rust module available throughout project cleanup",async()=>{
  const root=await mkdtemp(join(tmpdir(),"cleanup-real-project-")),anchor=new EditorView();
  const language={id:"rust",extensions:["rs"],fileNames:[],hasServer:true};
  const host=stdio(process.env.RUST_ANALYZER!,root,language);
  const count=64,original="pub fn value()->i32{42}\n",expected="pub fn value() -> i32 {\n    42\n}\n";
  const names=Array.from({length:count},(_,index)=>`module${index}`);
  const paths=names.map(name=>join(root,"src",name+".rs"));
  try{
    await mkdir(join(root,"src"));
    await writeFile(join(root,"Cargo.toml"),'[package]\nname="cleanup-project"\nversion="0.1.0"\nedition="2024"\n');
    await writeFile(join(root,"src","lib.rs"),names.map(name=>`pub mod ${name};\n`).join(""));
    await Promise.all(paths.map(path=>writeFile(path,original)));
    // Use real requests after an editor's earlier close has been admitted,
    // but deliberately hold that transport write until cleanup is underway.
    const session=lspSession(host,root,language.id);
    await session.didOpen(paths[0],1,original);
    const closeDocument=host.didClose;
    let release!:()=>void,closing=false;
    host.didClose=async(...args)=>{
      if(!closing){closing=true;await new Promise<void>(resolve=>{release=resolve;});}
      await closeDocument(...args);
    };
    const editorClose=session.didClose(paths[0],1);
    await vi.waitFor(()=>expect(closing).toBe(true));
    const before=performance.now();
    const pending=prepareWorkspaceCleanup(host,root,[language],paths,anchor,()=>true);
    await new Promise(resolve=>setTimeout(resolve,30));
    release();
    await editorClose;
    const edits=await pending;
    console.info(`real rust-analyzer cleanup: ${count} modules in ${Math.round(performance.now()-before)} ms`);
    expect(edits.map(edit=>edit.uri)).toEqual(paths.map(uriFromPath));
    expect(await Promise.all(paths.map(path=>readFile(path,"utf8")))).toEqual(paths.map(()=>original));
    await applyRenamePlan(edits,()=>true);
    expect(await Promise.all(paths.map(path=>readFile(path,"utf8")))).toEqual(paths.map(()=>expected));
  }finally{await stopLspSessions(root);anchor.destroy();await host.stop(root,language.id);await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
},60_000);

for(const [prefix,suffix,typed,candidate] of [
 ["public i32 Compute() { i32 measurement = 42; return ","; }\n","meas","measurement"],
 ["public class Meter { public i32 Measure() => 42; } public i32 Compute(Meter meter) { return meter.","; }\n","Mea","Measure"],
] as const)it.skipIf(!process.env.YOG_SCRIPT_ANALYZER)(`automatically activates actual Yog completion as ${typed} is typed, accepts result`,async()=>{
 const root=await mkdtemp(join(tmpdir(),"completion-lsp-")),path=join(root,"src","Main.ys");

 await mkdir(join(root,"src"));await writeFile(path,prefix+suffix);
 const language={id:"yog-script",extensions:["ys"],fileNames:[],hasServer:true};
 const host=stdio(process.env.YOG_SCRIPT_ANALYZER!,root,language);
 const view=new EditorView({parent:document.body,state:EditorState.create({doc:prefix+suffix,selection:{anchor:prefix.length},extensions:lspExtension(lspSession(host,root,language.id),path)})});
 try{
  for(const [index,ch] of [...typed].entries()){
   view.dispatch({changes:{from:prefix.length+index,insert:ch},selection:{anchor:prefix.length+index+1},userEvent:"input.type"});
   await new Promise(resolve=>setTimeout(resolve,35));
  }
  await vi.waitFor(()=>expect(currentCompletions(view.state).map(item=>item.label)).toContain(candidate),{timeout:5000});
  expect(selectedCompletion(view.state)?.label).toBe(candidate);
  await new Promise(resolve=>setTimeout(resolve,150));
  expect(acceptCompletion(view)).toBe(true);
  expect(view.state.doc.toString()).toBe(prefix+candidate+suffix);
 }finally{view.destroy();await stopLspSessions(root);await host.stop(root,language.id);await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
},15000);
