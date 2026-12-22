import { proposedDocument,type RenameDocumentEdit } from "./rename";
import { semanticLegend,lspSemanticRanges } from "./semanticTokens";

/** A negotiated optional LSP extension for an immutable proposed workspace
 * snapshot. The ordinary running document versions are never changed. */
export async function previewSemantic(
  connection:{start():Promise<unknown>;request<T>(method:string,params:unknown):Promise<T>},
  edits:readonly RenameDocumentEdit[],current:()=>boolean,
):Promise<readonly RenameDocumentEdit[]>{
  const capabilities=await connection.start().catch(()=>null);
  const supported=(capabilities as {experimental?:{semanticTokensPreview?:boolean}}|null)?.experimental?.semanticTokensPreview===true;
  const legend=semanticLegend(capabilities);
  if(!supported||!legend||!current())return edits;
  const proposed=edits.map(edit=>({uri:edit.uri,doc:proposedDocument(edit)}));
  const result=await connection.request<unknown>(
    "workspace/semanticTokensPreview",{documents:proposed.map(item=>({uri:item.uri,text:item.doc.toString()}))},
  ).catch(()=>null);
  if(!current()||!result||typeof result!=="object"||!("documents" in result)||!Array.isArray(result.documents))return edits;
  const byUri=new Map<string,number[]>();
  for(const item of result.documents){
    if(!item||typeof item!=="object"||typeof item.uri!=="string"||byUri.has(item.uri)||
      !item.tokens||!Array.isArray(item.tokens.data)||!item.tokens.data.every((n:unknown)=>typeof n==="number"))return edits;
    byUri.set(item.uri,item.tokens.data);
  }
  if(byUri.size!==edits.length||edits.some(edit=>!byUri.has(edit.uri)))return edits;
  return edits.map((edit,i)=>{
    const data=byUri.get(edit.uri);
    return Array.isArray(data)?{...edit,proposedSemantic:lspSemanticRanges(proposed[i].doc,legend,data)}:edit;
  });
}
