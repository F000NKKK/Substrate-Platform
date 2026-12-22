import {describe,expect,it} from "vitest";
import {splitResourceEdit} from "./resourceEdit";
const uri="file:///w/src/child.rs", old="file:///w/src/lib.rs";
const start={line:0,character:0},range={start,end:start};
const create={kind:"create",uri};
const insert={textDocument:{uri,version:null},edits:[{range,newText:"pub fn f() {}\n",insertTextFormat:1}]};
const source={textDocument:{uri:old,version:1},edits:[{range,newText:"mod child;\n"}]};
const split=(...documentChanges:unknown[])=>splitResourceEdit({documentChanges},"/w");
describe("single resource create",()=>{
  it("keeps existing edits and materializes exact new text only after CreateFile",()=>{
    expect(split(source,create,insert)).toEqual({text:{documentChanges:[source]},create:{path:"/w/src/child.rs",uri,contents:"pub fn f() {}\n"}});
    expect(split(create)).toMatchObject({create:{contents:""}});
    expect(split(source)).toEqual({text:{documentChanges:[source]}});
  });
  it("rejects unsafe resource operations and out-of-order/malformed edits",()=>{
    const cases:unknown[][]=[
      [{kind:"delete",uri}], [{kind:"rename",oldUri:old,newUri:uri}], [create,create],
      [{...create,uri:"file:///outside.rs"}], [{...create,uri:"file:///w/../outside.rs"}],
      [{...create,options:{overwrite:true}}], [{...create,options:{ignoreIfExists:true}}],
      [{...create,annotationId:"unreviewed"}], [insert,create], [create,insert,insert],
      [create,{...insert,textDocument:{uri,version:3}}],
      [create,{...insert,edits:[{range:{start,end:{line:0,character:1}},newText:"wrong"}]}],
      [create,{...insert,edits:[{range,newText:"bad",annotationId:"x"}]}],
      [create,{...insert,edits:[{range,newText:"${1:x}",insertTextFormat:2}]}],
    ];
    for(const changes of cases)expect(()=>split(...changes)).toThrow();
  });
});
