import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { indentUnit } from "@codemirror/language";
import { isBackendMessage,t } from "../infra/i18n";
import { messages } from "../infra/host/host.generated";
import { resolveEditorTheme } from "../widgets/Editor/code/editorThemes";
import { languageForPath } from "../widgets/Editor/code/languageEditors";
import type { EditorColorScheme } from "../infra/theme";
import { getEditorView } from "../widgets/Editor/registry/editorRegistry";
import { codeActionCandidates, resolvedActionEdit } from "./codeActions";
import { toPosition } from "./convert";
import { confirmedWorkspaceDocuments } from "./lspExtension";
import { languageFor, type LanguageInfo, type LspHost } from "./lspHost";
import { lspSession, type LspSession } from "./lspSession";
import { diskRenameBuffer, renameWorkspaceEdit, type RenameBuffer, type RenameDocumentEdit } from "./rename";
import { openDockRename, previewDockRename } from "./renameDockStore";
import { refinedSourceChanges } from "./sourceEdits";
import { semanticLegend,lspSemanticRanges } from "./semanticTokens";
import { uriFromPath } from "./uri";
import { parallelMap } from "./parallel";

const organizeImports = "source.organizeImports";
interface Capabilities {
  documentFormattingProvider?: boolean | object;
  codeActionProvider?: boolean | {codeActionKinds?: string[]; resolveProvider?: boolean};
}

function fineEdits(buffer:RenameBuffer, edits:readonly RenameDocumentEdit[]) {
  const state=EditorState.create({doc:buffer.doc});
  const changes=refinedSourceChanges(state,edits.flatMap(edit=>edit.changes));
  const result:{from:number;to:number;insert:string}[]=[];
  changes.iterChanges((from,to,_fromB,_toB,insert)=>result.push({from,to,insert:insert.toString()}));
  return result;
}

/** Source actions are authoritative. Formatting only contributes disjoint
 * edits against the same immutable snapshot; overlapping formatting must not
 * resurrect imports the analyzer removed. */
function combine(buffer:RenameBuffer,imports:readonly RenameDocumentEdit[],format:readonly RenameDocumentEdit[]) {
  const semantic=fineEdits(buffer,imports);
  const conflict=(a:typeof semantic[number],b:typeof semantic[number])=>
    a.from===b.from || a.from<b.to&&b.from<a.to;
  return [...semantic,...fineEdits(buffer,format).filter(edit=>!semantic.some(other=>conflict(edit,other)))].sort((a,b)=>a.from-b.from||a.to-b.to);
}

/** A server can be indexing while it already accepts document requests.
 * Retry only its exact ContentModified rejection, against the same guarded
 * protocol snapshot. A panic or other backend failure remains an error. */
async function cleanupRequest<T>(session:LspSession,current:()=>boolean,method:string,params:unknown):Promise<T>{
  for(let attempt=0;;attempt++){
    if(!current())throw new Error(t("Source changed; repeat the rename."));
    try{return await session.request<T>(method,params);}
    catch(error){
      if(attempt===5||!isBackendMessage(error)||error.text!==messages.lsp.error||error.args?.error?.toLowerCase()!=="content modified")throw error;
      await new Promise(resolve=>setTimeout(resolve,50*2**attempt));
    }
  }
}

async function documentCleanup(session:LspSession, uri:string,buffer:RenameBuffer,caps:Capabilities,current:()=>boolean):Promise<RenameDocumentEdit|undefined>{
  const request=<T>(method:string,params:unknown)=>cleanupRequest<T>(session,current,method,params);
  const checked=(response:unknown)=>renameWorkspaceEdit(response,new Map([[uri,buffer]]))??[];
  const provider=caps.codeActionProvider;
  let imports:readonly RenameDocumentEdit[]=[];
  if(typeof provider==="object"&&provider.codeActionKinds?.includes(organizeImports)){
    const candidates=codeActionCandidates(await request("textDocument/codeAction",{
      textDocument:{uri},range:{start:{line:0,character:0},end:toPosition(buffer.doc,buffer.doc.length)},
      context:{diagnostics:[],only:[organizeImports],triggerKind:1},
    }),provider.resolveProvider===true).filter(action=>action.kind===organizeImports);
    // Do not guess which of multiple alternative actions to apply.
    const action=candidates.length===1?candidates[0]:candidates.filter(candidate=>candidate.isPreferred).length===1?candidates.find(candidate=>candidate.isPreferred):undefined;
    if(action)imports=checked(await resolvedActionEdit(action,action=>request("codeAction/resolve",action)));
  }
  let format:readonly RenameDocumentEdit[]=[];
  if(caps.documentFormattingProvider){
    const state=buffer.view.state;
    const edits=await request<unknown[]|null>("textDocument/formatting",{
      textDocument:{uri},options:{tabSize:state.tabSize,insertSpaces:!state.facet(indentUnit).includes("\t")},
    });
    if(edits)format=checked({changes:{[uri]:edits}});
  }
  const changes=combine(buffer,imports,format);
  return changes.length?{...buffer,uri,changes}:undefined;
}

/** Uses existing sessions and temporary protocol documents (not editor tabs);
 * one workspace snapshot and one guarded transaction for all files. */
export async function prepareWorkspaceCleanup(host:LspHost,root:string,languages:readonly LanguageInfo[],paths:readonly string[],anchor:EditorView,current:()=>boolean,retainGuard?:(guard:()=>boolean)=>void,anchorForPath?:(path:string)=>EditorView):Promise<readonly RenameDocumentEdit[]> {
  const workspace=host.workspaceText?.(root);
  if(!workspace)throw new Error(t("Rename contains unsupported or stale file changes."));
  const groups=new Map<string,string[]>();
  const base=root.replace(/\\/g,"/").replace(/\/$/,"");
  for(const path of new Set(paths)){
    const normalized=path.replace(/\\/g,"/");
    if(!normalized.startsWith(base+"/")||normalized.slice(base.length+1).split("/").some(part=>!part||part==="."||part===".."))continue;
    const language=languageFor(languages,path);
    if(!language?.hasServer)continue;
    const entries=groups.get(language.id)??[];
    entries.push(path);groups.set(language.id,entries);
  }
  const stale=()=>new Error(t("Source changed; repeat the rename."));
  const checks:(()=>boolean)[]=[];
  let prepared=false;
  const valid=()=>current()&&checks.every(check=>check());
  // Flush every currently open buffer before asking any server.
  const sessions=await Promise.all([...groups].map(async([language,files])=>{
    const session=lspSession(host,root,language);
    // Optional servers may not be installed. Their existing session startup
    // reports the failure; do not prevent cleanup of available languages.
    const capabilities=await session.start().catch(()=>null) as Capabilities|null;
    if(!capabilities||(!capabilities.documentFormattingProvider&&
      !(typeof capabilities.codeActionProvider==="object"&&capabilities.codeActionProvider.codeActionKinds?.includes(organizeImports))))return null;
    const guard=await confirmedWorkspaceDocuments(session,new AbortController().signal,()=>prepared);
    if(!guard||!current())throw stale();
    checks.push(guard);
    return {session,files,capabilities};
  }));
  const available=sessions.filter(session=>session!==null);
  if(groups.size&&!available.length)throw new Error(t("No language server supports formatting."));
  // Every language owns a separate session. Keep a small number of jobs
  // in flight rather than doing the whole solution one RPC at a time.
  const edits=await parallelMap(available,3,async({session,files,capabilities})=>{
    if(!valid())throw stale();
    const snapshots=await parallelMap(files,8,async path=>{
      if(!valid())throw stale();
      const view=getEditorView(path);
      if(view){
        if(view.state.readOnly)return null;
        const version=session.documentVersion(path);
        if(version===undefined)throw stale();
        return {uri:uriFromPath(path),buffer:{view,doc:view.state.doc,version}};
      }
      const text=await workspace.read(path);
      if(!valid())throw stale();
      return {uri:uriFromPath(path),buffer:diskRenameBuffer(anchorForPath?.(path)??anchor,path,text,workspace,1),temporary:{path,text}};
    });
    const buffers=snapshots.filter(snapshot=>snapshot!==null);
    const temporary=buffers.flatMap(snapshot=>snapshot.temporary?[snapshot.temporary]:[]);
    if(!valid())throw stale();
    return session.withTemporaryDocuments(temporary,async()=>{
      const legend=semanticLegend(capabilities);
      return parallelMap(buffers,4,async({uri,buffer})=>{
        if(!valid())throw stale();
        let edit=await documentCleanup(session,uri,buffer,capabilities,valid);
        // Only changed closed files need semantic roles for the dock. The
        // existing session analyzes the exact temporary snapshot, once.
        if(edit?.disk&&legend&&anchorForPath){
          const tokens=await session.request<{data:number[]}|null>("textDocument/semanticTokens/full",{textDocument:{uri}}).catch(()=>null);
          if(tokens&&Array.isArray(tokens.data))edit={...edit,disk:{...edit.disk,semantic:lspSemanticRanges(edit.doc,legend,tokens.data)}};
        }
        return edit;
      });
    },valid);
  });
  if(!valid())throw stale();
  prepared=true;
  retainGuard?.(valid);
  return edits.flat().filter(edit=>edit!==undefined);
}

/** Existing dock preview and transactional apply, even when no editor is open. */
export function previewWorkspaceCleanup(host:LspHost,root:string,languages:readonly LanguageInfo[],paths:readonly string[],name:string,caption:string,current:()=>boolean,emptyMessage:string,appearance?:{colors:EditorColorScheme;tabSize:number}):boolean {
  const extensions=appearance?[resolveEditorTheme(appearance.colors),EditorState.tabSize.of(appearance.tabSize),indentUnit.of(" ".repeat(appearance.tabSize))]:[];
  const anchor=new EditorView({state:EditorState.create({extensions})});
  // One detached preview view per registered language (not one per file).
  // Keep the real parser and the user's current theme when every file is closed.
  const previewViews=new Map<string,EditorView>();
  const anchorForPath=(path:string)=>{
    const id=languageFor(languages,path)?.id??"";
    const existing=previewViews.get(id);if(existing)return existing;
    const preview=new EditorView({state:EditorState.create({extensions:[...extensions,languageForPath(path)??[]]})});
    previewViews.set(id,preview);return preview;
  };
  let alive=true;
  const finish=()=>{alive=false;anchor.destroy();for(const view of previewViews.values())view.destroy();};
  let checked:readonly RenameDocumentEdit[]=[];
  let guard=()=>true;
  const active=()=>alive&&current();
  const valid=()=>active()&&guard()&&checked.every(edit=>edit.disk||edit.view.dom.isConnected&&edit.view.state.doc===edit.doc);
  const opened=openDockRename({view:anchor,placeholder:"",fixedName:name,caption,current:valid,
    emptyMessage,groupPreviewLines:true,request:async()=>checked=await prepareWorkspaceCleanup(host,root,languages,paths,anchor,active,next=>guard=next,anchorForPath),onFinish:finish});
  if(!opened){finish();return false;}
  void previewDockRename();
  return true;
}
