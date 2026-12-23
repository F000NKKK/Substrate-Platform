// Real CodeEditor and its generic LSP extension, with deliberately deferred
// protocol replies. This fixture does not launch a native language server.
import { createRoot } from "react-dom/client";
import { rust } from "@codemirror/lang-rust";
import { ThemeProvider } from "../src/infra/theme";
import { StateStoreProvider, localStorageStore } from "../src/infra/state";
import { CodeEditor } from "../src/widgets/Editor/code/CodeEditor";
import { lspExtension } from "../src/lsp/lspExtension";
import { formatLanguageDocument } from "../src/lsp/languageIntelligence";
import { applyRenamePlan } from "../src/lsp/renameApply";
import { uriFromPath } from "../src/lsp/uri";
import { LspSession } from "../src/lsp/lspSession";
import type { LspHost } from "../src/lsp/lspHost";
import { installTauriMock } from "./tauriMock.mjs";
import "../src/infra/tokens/tokens.css";
import "../src/infra/tokens/base.css";

installTauriMock();
const source = [
  "fn main() {",
  "    let count = calculate(2);",
  '    println!("{}", count);',
  "}",
  "",
  "fn calculate(value: i32) -> i32 {",
  "    value * 2",
  "}",
  ...Array.from({length:80},(_,i)=>"// additional source line "+i),
].join("\n");
const reply = (method: string, edited: boolean) => {
  if (method === "textDocument/codeLens") return [0,5].map((line,i)=>({
    range:{start:{line,character:3},end:{line,character:4}},
    command:{title:"References",command:"substrate.findReferences",arguments:[edited?6+i:2+i]},
  }));
  if (method === "textDocument/inlayHint") return [{position:{line:1,character:13},label:edited?": i64":": i32",kind:1}];
  if (method === "textDocument/semanticTokens/full") return {data:[0,3,4,0,0,5,3,9,0,0]};
  return null;
};
let edited=false, released=false, liveSource=source;
const pending=new Map<string,()=>void>();
const actions:string[]=[];
const empty=async()=>{};
const host:LspHost={
  languages:async()=>[],start:async()=>({referencesProvider:true,documentFormattingProvider:true,codeLensProvider:{},inlayHintProvider:true,
    semanticTokensProvider:{full:true,legend:{tokenTypes:["function"]}}}),
  request:async<T,>(_root:string,_language:string,method:string):Promise<T>=>{
    if(method==="textDocument/formatting"){
      const lines=liveSource.split("\n"),last=lines.length-1;
      return [{range:{start:{line:0,character:0},end:{line:last,character:lines[last].length}},newText:liveSource.replace("calculate(3)","calculate(4)").replace("value * 2","value * 3")}] as T;
    }
    const result=reply(method,edited);
    if(method==="textDocument/references") actions.push(method);
    if(result!==null && edited && !released) return new Promise<T>(resolve=>pending.set(method,()=>resolve(result as T)));
    return result as T;
  },
  notify:empty,didOpen:empty,didClose:empty,didChange:empty,didSave:empty,stop:empty,
  onNotification:async()=>()=>{},onOutput:async()=>()=>{},
};
const path="/fixture/code.rs";
const session=new LspSession(host,"/fixture","generic");
const extensions=[lspExtension(session,path)], language=rust();
createRoot(document.getElementById("root")!).render(
  <ThemeProvider><StateStoreProvider store={localStorageStore}>
    <div style={{height:"100%",padding:12}}>
      <CodeEditor path={path} content={source} onChange={text=>{liveSource=text;}} language={language} extensions={extensions}
        onViewReady={view=>Object.assign(window,{refreshProbe:{
          edit(){edited=true;const pos=view.state.doc.toString().indexOf("(2)")+1;view.dispatch({changes:{from:pos,to:pos+1,insert:"3"}});},
          waiting:()=>pending.size,
          release(){released=true;for(const finish of pending.values())finish();pending.clear();},
          actions:()=>actions.length,
          scroll(){view.scrollDOM.scrollTop=500;},
          scrollTop:()=>view.scrollDOM.scrollTop,
          async format(){return formatLanguageDocument(view);},
          async refactor(){
            const doc=view.state.doc,next=doc.toString().replace("calculate(4)","calculate(5)").replace("value * 3","value * 4");
            await applyRenamePlan([{view,doc,uri:uriFromPath(path),version:1,changes:[{from:0,to:doc.length,insert:next}]}],()=>view.state.doc===doc);
          },
        }})}/>
    </div>
  </StateStoreProvider></ThemeProvider>,
);
