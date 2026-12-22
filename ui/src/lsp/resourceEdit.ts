import { t } from "../infra/i18n/i18n";
import { pathFromUri, uriFromPath } from "./uri";

export interface CreatedText { path: string; uri: string; contents: string }
const object=(value:unknown):Record<string,unknown>|undefined=>typeof value==="object"&&value!==null&&!Array.isArray(value)?value as Record<string,unknown>:undefined;
const unsupported=()=>new Error(t("Rename contains unsupported or stale file changes."));
const uriKey=(value:unknown)=>{
  if(typeof value!=="string")throw unsupported();
  const path=pathFromUri(value);
  if(!path)throw unsupported();
  return {path,uri:uriFromPath(path)};
};
const atZero=(value:unknown)=>{const position=object(value);return position?.line===0&&position.character===0;};

/** A single new file plus existing text edits. No overwrite, delete, rename,
 * annotation, implicit directory creation, or ambiguous ordered edit. */
export function splitResourceEdit(response:unknown,root:string):{text:unknown;create?:CreatedText}{
  const value=object(response);
  if(!value||!Array.isArray(value.documentChanges)||!value.documentChanges.some(change=>object(change)?.kind!==undefined))return {text:response};
  if(value.changes!==undefined)throw unsupported();
  const changes:unknown[]=[];
  let create:CreatedText|undefined, populated=false;
  const rootPath=root.replace(/\\/g,"/").replace(/\/$/,"");
  for(const raw of value.documentChanges){
    const item=object(raw);
    if(!item)throw unsupported();
    if(item.kind!==undefined){
      if(item.kind!=="create"||create||item.annotationId!==undefined)throw unsupported();
      const options=object(item.options);
      if(item.options!==undefined&&(!options||Object.entries(options).some(([key,option])=>!(key==="overwrite"||key==="ignoreIfExists")||option!==false)))throw unsupported();
      const {path,uri}=uriKey(item.uri), normalized=path.replace(/\\/g,"/");
      if(!normalized.startsWith(rootPath+"/")||normalized.endsWith("/")||normalized.split("/").some(part=>part===".."||part===".")||normalized.includes("\0"))throw unsupported();
      if(changes.some(change=>uriKey(object(object(change)?.textDocument)?.uri).uri===uri))throw unsupported();
      create={path,uri,contents:""};
      continue;
    }
    const document=object(item.textDocument);
    if(!document||!Array.isArray(item.edits))throw unsupported();
    if(uriKey(document.uri).uri!==create?.uri){changes.push(item);continue;}
    if(populated||document.version!=null||item.edits.length>1)throw unsupported();
    populated=true;
    if(!item.edits.length)continue;
    const edit=object(item.edits[0]),range=object(edit?.range);
    if(!edit||edit.annotationId!==undefined||typeof edit.newText!=="string"||!atZero(range?.start)||!atZero(range?.end)||(edit.insertTextFormat!==undefined&&edit.insertTextFormat!==1))throw unsupported();
    create.contents=edit.newText;
  }
  if(!create)throw unsupported();
  return {text:{documentChanges:changes},create};
}
