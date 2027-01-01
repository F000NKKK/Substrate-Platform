import { act,createElement,useMemo } from "react";
import { createRoot } from "react-dom/client";
import { expect,it,vi } from "vitest";
import type { EditorView } from "@codemirror/view";
import { ThemeProvider } from "../infra/theme";
import { TextEditor } from "../widgets/Editor/code/TextEditor";
import { lspExtension } from "./lspExtension";
import type { LspHost,LspNotification } from "./lspHost";
import { stopLspSessions,useLspSession } from "./lspSession";
import { messages } from "../infra/host/host.generated";

vi.mock("@tauri-apps/api/event",()=>({listen:vi.fn(async()=>()=>{}),emit:vi.fn(async()=>{})}));

it("recovers both live documents after startup failure and unexpected process exit, without saving or duplicate launches",async()=>{
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const root="/language-recovery",lang="test-language";
  let deliver:(notification:LspNotification)=>void=()=>{};
  const start=vi.fn<()=>Promise<unknown>>()
    .mockRejectedValueOnce({text:messages.lsp.stopped,args:{server:lang}})
    .mockResolvedValue({hoverProvider:true});
  // Hold each failing server's shutdown until its unsaved edit has been
  // made. Recovery may otherwise win a wall-clock race on a busy CI runner.
  let releaseFirstStop!:()=>void,releaseSecondStop!:()=>void;
  const firstStopped=new Promise<void>(resolve=>{releaseFirstStop=resolve;});
  const secondStopped=new Promise<void>(resolve=>{releaseSecondStop=resolve;});
  const opens=vi.fn(async()=>{}),stops=vi.fn<()=>Promise<void>>()
    .mockReturnValueOnce(firstStopped).mockReturnValueOnce(secondStopped).mockResolvedValue(undefined);
  const host:LspHost={
    languages:async()=>[],start,request:async<T,>()=>null as T,
    notify:async()=>{},didOpen:opens,didChange:async()=>{},didSave:vi.fn(async()=>{}),didClose:async()=>{},stop:stops,
    onNotification:async handler=>{deliver=handler;return()=>{};},onOutput:async()=>()=>{},
  };
  const views=new Map<string,EditorView>(),parent=document.body.appendChild(document.createElement("div")),mount=createRoot(parent);
  function Probe({path}:{path:string}){
    const session=useLspSession(host,root,lang);
    const extensions=useMemo(()=>session?[lspExtension(session,path)]:[],[session,path]);
    return <TextEditor path={path} content={path.endsWith("a")?"first":"second"} onChange={()=>{}} extensions={extensions} onViewReady={view=>{views.set(path,view);}}/>;
  }
  try{
    await act(async()=>mount.render(createElement(ThemeProvider,null,<><Probe path={root+"/a"}/><Probe path={root+"/b"}/></>)));
    await act(async()=>{await vi.waitFor(()=>expect(stops).toHaveBeenCalledTimes(1));});
    const first=views.get(root+"/a")!,second=views.get(root+"/b")!;
    // Edit while the first process is down, then verify the new process sees
    // the current buffers instead of their disk or mount-time contents.
    await act(async()=>first.dispatch({changes:{from:5,insert:" unsaved"}}));
    await act(async()=>{releaseFirstStop();await new Promise(resolve=>setTimeout(resolve,750));});
    expect(start).toHaveBeenCalledTimes(2);
    await vi.waitFor(()=>expect(opens).toHaveBeenCalledTimes(2));
    expect(opens).toHaveBeenCalledWith(root,lang,root+"/a",1,"first unsaved");
    expect(opens).toHaveBeenCalledWith(root,lang,root+"/b",1,"second");
    expect(views.get(root+"/a")).toBe(first);
    expect(views.get(root+"/b")).toBe(second);
    // A native idle death must restart too, not only the next editor request.
    await act(async()=>deliver({root,language:lang,method:"substrate/serverStopped",params:{reason:"test process died"}}));
    await act(async()=>second.dispatch({changes:{from:6,insert:" edited"}}));
    await act(async()=>{releaseSecondStop();await new Promise(resolve=>setTimeout(resolve,1250));});
    expect(start).toHaveBeenCalledTimes(3);
    await vi.waitFor(()=>expect(opens).toHaveBeenCalledTimes(4));
    expect(opens).toHaveBeenLastCalledWith(root,lang,root+"/b",1,"second edited");
    expect(host.didSave).not.toHaveBeenCalled();
    expect(stops).toHaveBeenCalledTimes(2);
    // Explicit shutdown must cancel a scheduled restart.
    await act(async()=>deliver({root,language:lang,method:"substrate/serverStopped",params:{}}));
    await act(async()=>mount.unmount());
    await stopLspSessions(root);
    await new Promise(resolve=>setTimeout(resolve,2100));
    expect(start).toHaveBeenCalledTimes(3);
  }finally{releaseFirstStop();releaseSecondStop();await stopLspSessions(root);await act(async()=>mount.unmount());parent.remove();}
},12000);
