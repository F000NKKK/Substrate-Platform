import { expect,it } from "vitest";
import { fileOperationMatches,fileRenameParams } from "./fileOperations";

function cap(glob:string,matches:"file"|"folder"="file",ignoreCase=false){
  return {workspace:{fileOperations:{willRename:{filters:[{scheme:"file",pattern:{glob,matches,options:{ignoreCase}}}]}}}};
}
const move={from:"/project/src/Thing.rs",to:"/project/src/New.rs",kind:"file" as const};
it("uses the registered file-operation glob and operation kind only",()=>{
  expect(fileOperationMatches(cap("**/*.rs"),"willRename","/project",move)).toBe(true);
  expect(fileOperationMatches(cap("**/*.{rs,ys}"),"willRename","/project",move)).toBe(true);
  expect(fileOperationMatches(cap("src/[A-Z]*.rs"),"willRename","/project",move)).toBe(true);
  expect(fileOperationMatches(cap("src/[!A-Z]*.rs"),"willRename","/project",move)).toBe(false);
  expect(fileOperationMatches(cap("**/*.RS","file",true),"willRename","/project",move)).toBe(true);
  expect(fileOperationMatches(cap("**","folder"),"willRename","/project",move)).toBe(false);
  expect(fileOperationMatches(cap("**","folder"),"willRename","/project",{...move,from:"/project/src",to:"/project/code",kind:"folder"})).toBe(true);
  expect(fileOperationMatches(cap("**/*.rs"),"didRename","/project",move)).toBe(false);
});
it("refuses other workspaces and malformed patterns, encodes the exact old and new URI",()=>{
  expect(fileOperationMatches(cap("**"),"willRename","/project",{...move,to:"/outside/new.rs"})).toBe(false);
  expect(fileOperationMatches(cap("**"),"willRename","/project",{...move,to:"/project/../outside.rs"})).toBe(false);
  expect(fileOperationMatches(cap("**/{rs"),"willRename","/project",move)).toBe(false);
  expect(fileRenameParams({...move,to:"/project/src/new #.rs"})).toEqual({files:[{oldUri:"file:///project/src/Thing.rs",newUri:"file:///project/src/new%20%23.rs"}]});
});

it("rejects malformed or excessively branching server patterns without freezing the editor",()=>{
  expect(fileOperationMatches(cap("**/*.{rs,{ys,ts}}"),"willRename","/project",move)).toBe(true);
  expect(fileOperationMatches(cap("**/*.{rs,ys"),"willRename","/project",move)).toBe(false);
  expect(fileOperationMatches(cap("**/"+ "{a,b}".repeat(30)+"*.rs"),"willRename","/project",move)).toBe(false);
});
