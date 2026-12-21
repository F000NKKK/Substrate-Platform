import { uriFromPath } from "./uri";

export interface FileMove {
  readonly from: string;
  readonly to: string;
  readonly kind: "file" | "folder";
}
type Phase = "willRename" | "didRename";

function object(value:unknown):Record<string,unknown>|undefined{
  return typeof value==="object"&&value!==null&&!Array.isArray(value)?value as Record<string,unknown>:undefined;
}

/** Expand standard LSP glob braces; nested alternatives are supported.
 * A malformed registration is not treated as an unrestricted match. */
function alternatives(pattern:string):string[] {
  // A server can advertise arbitrary globs. Bound expansion rather than
  // recursively constructing an exponential number of alternatives.
  const pending=[pattern],result:string[]=[];
  let budget=1024;
  while(pending.length){
    if(--budget<0)return [];
    const next=pending.pop()!,first=next.indexOf("{");
    if(first<0){
      if(next.includes("}"))return [];
      result.push(next);continue;
    }
    let depth=0,start=first+1,closed=false;
    const branches:string[]=[];
    for(let i=first;i<next.length;i++){
      const c=next[i];
      if(c==="{")depth++;
      else if(c==="}")depth--;
      if((c===","&&depth===1)||(c==="}"&&depth===0)){
        branches.push(next.slice(start,i));
        start=i+1;
        if(depth===0){
          if(branches.length+pending.length>budget)return [];
          pending.push(...branches.map(branch=>next.slice(0,first)+branch+next.slice(i+1)));
          closed=true;break;
        }
      }
    }
    if(!closed||pending.length>budget)return [];
  }
  return result;
}

/** Match a path segment with a linear dynamic-programming table. No
 * synthesised regular expressions or backtracking from server patterns. */
function segment(pattern:string,text:string):boolean{
  let current=Array.from({length:text.length+1},(_,i)=>i===0);
  for(let i=0;i<pattern.length;i++){
    const c=pattern[i],next=new Array<boolean>(text.length+1).fill(false);
    if(c==="*"){
      next[0]=current[0];
      for(let j=1;j<=text.length;j++)next[j]=current[j]||next[j-1];
    }else{
      let accepts=(ch:string)=>c==="?"||c===ch;
      if(c==="["){
        const end=pattern.indexOf("]",i+1);
        if(end<0)return false;
        let chars=pattern.slice(i+1,end);i=end;
        const negate=chars.startsWith("!");
        if(negate)chars=chars.slice(1);
        accepts=ch=>{
          let hit=false;
          for(let k=0;k<chars.length;k++){
            if(k+2<chars.length&&chars[k+1]==="-"){hit ||= chars[k]<=ch&&ch<=chars[k+2];k+=2;}
            else hit ||= chars[k]===ch;
          }
          return negate?!hit:hit;
        };
      }
      for(let j=1;j<=text.length;j++)next[j]=current[j-1]&&accepts(text[j-1]);
    }
    current=next;
  }
  return current[text.length];
}

function matchPath(pattern:string,path:string):boolean{
  const filters=pattern.split("/"),parts=path.split("/");
  let current=Array.from({length:parts.length+1},(_,i)=>i===0);
  for(const filter of filters){
    const next=new Array<boolean>(parts.length+1).fill(false);
    if(filter==="**"){
      next[0]=current[0];
      for(let j=1;j<=parts.length;j++)next[j]=current[j]||next[j-1];
    } else for(let j=1;j<=parts.length;j++)next[j]=current[j-1]&&segment(filter,parts[j-1]);
    current=next;
  }
  return current[parts.length];
}

function inside(root:string,path:string):string|undefined {
  const normalized=path.replace(/\\/g,"/"),base=root.replace(/\\/g,"/").replace(/\/$/,"");
  if(!normalized.startsWith(base+"/")||normalized.split("/").some(part=>part===".."||part==="."))return undefined;
  return normalized.slice(base.length+1);
}

export function fileMoveWithinWorkspace(root:string,move:FileMove):boolean {
  const from=inside(root,move.from),to=inside(root,move.to);
  return !!from&&!!to&&from!==to&&!(move.kind==="folder"&&to.startsWith(from+"/"));
}

/** Match only the server's declared standard filters and workspace. No
 * language names, filename conventions or class heuristics are involved. */
export function fileOperationMatches(capabilities:unknown,phase:Phase,root:string,move:FileMove):boolean{
  const from=inside(root,move.from),to=inside(root,move.to);
  if(!fileMoveWithinWorkspace(root,move)||from===undefined||to===undefined)return false;
  const workspace=object(object(capabilities)?.workspace),operations=object(workspace?.fileOperations);
  const registration=object(operations?.[phase]);
  if(!Array.isArray(registration?.filters))return false;
  return registration.filters.some(value=>{
    const filter=object(value),pattern=object(filter?.pattern),glob=pattern?.glob;
    if(!pattern||typeof glob!=="string"||(filter?.scheme!==undefined&&filter.scheme!=="file")||(pattern.matches!==undefined&&pattern.matches!==move.kind))return false;
    const ignoreCase=object(pattern.options)?.ignoreCase===true;
    const lower=(text:string)=>ignoreCase?text.toLowerCase():text;
    const alternativesToMatch=alternatives(lower(glob));
    return alternativesToMatch.some(glob=>[from,to,move.from.replace(/\\/g,"/"),move.to.replace(/\\/g,"/")].some(path=>matchPath(glob,lower(path))));
  });
}

export function fileRenameParams(move:FileMove){
  return {files:[{oldUri:uriFromPath(move.from),newUri:uriFromPath(move.to)}]};
}
