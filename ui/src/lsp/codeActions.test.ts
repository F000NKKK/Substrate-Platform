import { describe, expect, it, vi } from "vitest";
import { Text } from "@codemirror/state";
import { actionDiagnostics, codeActionCandidates, resolvedActionEdit } from "./codeActions";

const edit={changes:{"file:///w/main.rs":[]}};
const range=(start:number,end:number)=>({start:{line:0,character:start},end:{line:0,character:end}});
describe("LSP code action literals",()=>{
  it("rejects commands, disabled and ambiguous actions",()=>{
    const lazy={title:"Lazy",kind:"quickfix",data:{opaque:1}};
    const direct={title:"Extract",kind:"refactor.extract",edit};
    const response=[lazy,direct,{title:"Disabled",disabled:{reason:"x"},edit},{title:"Command",command:"execute"},{title:"Action+command",edit,command:{title:"x",command:"execute"}},{title:"Duplicate",edit},{title:"Duplicate",edit}];
    expect(codeActionCandidates(response,false)).toEqual([direct]);
    expect(codeActionCandidates(response,true)).toEqual([lazy,direct]);
  });
  it("honors the selected identity and never executes a resolution command",async()=>{
    const action={title:"Fix",kind:"quickfix",data:{opaque:1}};
    const resolve=vi.fn(async()=>({...action,edit}));
    expect(await resolvedActionEdit(action,resolve)).toBe(edit);
    expect(resolve).toHaveBeenCalledWith(action);
    await expect(resolvedActionEdit(action,async()=>({...action,title:"Changed",edit}))).rejects.toThrow();
    await expect(resolvedActionEdit(action,async()=>({...action,edit,command:{title:"x",command:"execute"}}))).rejects.toThrow();
  });
  it("keeps opaque diagnostics and excludes stale malformed UTF-16 ranges",()=>{
    const doc=Text.of(["😀abc"]);
    const diagnostic={range:range(2,4),message:"error",code:123,data:{server:[1,2]}};
    expect(actionDiagnostics(doc,[diagnostic,{range:range(1,2),message:"bad"}],2,2)).toEqual([diagnostic]);
    expect(actionDiagnostics(doc,[diagnostic],5,5)).toEqual([]);
  });
});
