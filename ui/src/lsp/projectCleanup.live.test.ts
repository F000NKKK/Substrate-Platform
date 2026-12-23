import { spawn,type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdtemp,readFile,writeFile,mkdir,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect,it } from "vitest";
import { EditorView } from "@codemirror/view";
import { applyRenamePlan } from "./renameApply";
import { prepareWorkspaceCleanup } from "./projectCleanup";
import { stopLspSessions } from "./lspSession";
import { uriFromPath } from "./uri";
import type { LanguageInfo,LspHost } from "./lspHost";

function stdio(executable:string,root:string,language:LanguageInfo){
  let process:ChildProcessWithoutNullStreams|undefined,bytes=Buffer.alloc(0),sequence=0;
  const requests=new Map<number,{resolve:(value:unknown)=>void;reject:(reason:unknown)=>void}>();
  const send=(message:object)=>{
    const payload=Buffer.from(JSON.stringify({jsonrpc:"2.0",...message}));
    process!.stdin.write(Buffer.concat([Buffer.from(`Content-Length: ${payload.length}\r\n\r\n`),payload]));
  };
  const request=<T>(method:string,params:unknown):Promise<T>=>new Promise((resolve,reject)=>{
    const id=++sequence;
    requests.set(id,{resolve:resolve as (value:unknown)=>void,reject});
    send({id,method,params});
  });
  const notify=(method:string,params:unknown)=>send({method,params});
  const host:LspHost={
    languages:async()=>[language],
    start:async()=>{
      process=spawn(executable,[],{cwd:root});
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
            if(message.error)pending?.reject(Error(JSON.stringify(message.error)));else pending?.resolve(message.result);
          }
        }
      });
      const initialized=await request<{capabilities:unknown}>("initialize",{processId:null,rootUri:uriFromPath(root),workspaceFolders:[{uri:uriFromPath(root),name:"fixture"}],capabilities:{textDocument:{codeAction:{codeActionLiteralSupport:{codeActionKind:{valueSet:["source.organizeImports"]}}}}}});
      notify("initialized",{});return initialized.capabilities;
    },
    request:<T>(_r:string,_l:string,method:string,params:unknown)=>request<T>(method,params),
    notify:async(_r,_l,method,params)=>notify(method,params),
    didOpen:async(_r,_l,path,version,text)=>notify("textDocument/didOpen",{textDocument:{uri:uriFromPath(path),languageId:language.id,version,text}}),
    didChange:async(_r,_l,path,version,text)=>notify("textDocument/didChange",{textDocument:{uri:uriFromPath(path),version},contentChanges:[{text}]}),
    didSave:async()=>{},didClose:async(_r,_l,path)=>notify("textDocument/didClose",{textDocument:{uri:uriFromPath(path)}}),
    stop:async()=>{if(process&&!process.killed)process.kill();},
    onNotification:async()=>()=>{},onOutput:async()=>()=>{},
    workspaceText:()=>({read:path=>readFile(path,"utf8"),replace:async replacements=>{
      for(const file of replacements)expect(await readFile(file.path,"utf8")).toBe(file.expected);
      for(const file of replacements)await writeFile(file.path,file.replacement);
    }}),
  };
  return host;
}

for(const [id,extension,executable,original] of [
  ["rust","rs",process.env.RUST_ANALYZER,"pub fn value()->i32{42}\n"],
  ["yog-script","ys",process.env.YOG_SCRIPT_ANALYZER,"public i32 Value(){return 42;}\n"],
] as const){
  it.skipIf(!executable)(`formats two real ${id} files using the actual stdio analyzer, without opening editors`,async()=>{
    const root=await mkdtemp(join(tmpdir(),"cleanup-lsp-")),anchor=new EditorView();
    try{
      await mkdir(join(root,"src"));
      if(id==="rust")await writeFile(join(root,"Cargo.toml"),'[package]\nname="cleanup-fixture"\nversion="0.1.0"\nedition="2024"\n');
      const paths=[join(root,"src",`lib.${extension}`),join(root,"src",`other.${extension}`)];
      await Promise.all(paths.map(path=>writeFile(path,original)));
      const language={id,extensions:[extension],fileNames:[],hasServer:true};
      const host=stdio(executable!,root,language);
      const edits=await prepareWorkspaceCleanup(host,root,[language],paths,anchor,()=>true);
      expect(edits.length).toBe(2);
      expect(await readFile(paths[0],"utf8")).toBe(original);
      await applyRenamePlan(edits,()=>true);
      const formatted=await Promise.all(paths.map(path=>readFile(path,"utf8")));
      expect(formatted[0]).not.toBe(original);expect(formatted[0]).toBe(formatted[1]);
      expect(formatted[0]).toContain("42");
    }finally{await stopLspSessions(root);anchor.destroy();await rm(root,{recursive:true,force:true});}
  },60_000);
}
