import { afterEach, describe, expect, it, vi } from "vitest";
import { invokeCommand } from "../infra/host/invokeCommand";
import { LOOK_IN, beginReferenceSearch, clearFindResults, completeReferenceSearch, getFindResults, markFindResultsStale, refreshFindResults, runFind, showReplaceResults } from "./findStore";

vi.mock("@tauri-apps/api/core",()=>({Channel:class {onmessage?: (value:unknown)=>void;}}));
vi.mock("../infra/host/invokeCommand",()=>({invokeCommand:vi.fn(async()=>({matchingLines:0,matchingFiles:0,filesSearched:1,truncated:false,cancelled:false}))}));
afterEach(()=>{clearFindResults();vi.clearAllMocks();});

describe("find result freshness",()=>{
  it("invalidates an in-flight refreshed reference query and retains its dock identity",()=>{
    const refresh:()=>boolean=vi.fn(()=>{beginReferenceSearch("Refs",undefined,refresh,true);return true;});
    const original=beginReferenceSearch("Refs",undefined,refresh);
    completeReferenceSearch(original.id,"/w",[]);
    markFindResultsStale();
    expect(refreshFindResults("/w",[])).toBe(true);
    expect(getFindResults().references?.id).toBe(original.id);
    expect(getFindResults().stale).toBe(true);
    expect(refresh).toHaveBeenCalledOnce();
  });
  it("requeries the original current-file scope with its latest text, never another active file",async()=>{
    await runFind({caption:"Find all hello",root:"/w",lookIn:LOOK_IN.current,query:{pattern:"hello",matchCase:false,wholeWord:false,regex:false,fileMask:""},documents:[{path:"/w/a.rs",text:"hello"}]});
    markFindResultsStale();
    expect(getFindResults().stale).toBe(true);
    expect(refreshFindResults("/w",[{path:"/w/a.rs",text:"new hello"},{path:"/w/b.rs",text:"other"}])).toBe(true);
    await vi.waitFor(()=>expect(getFindResults().running).toBe(false));
    expect(vi.mocked(invokeCommand).mock.calls[1][1]).toMatchObject({request:{documents:[{path:"/w/a.rs",text:"new hello"}]}});
    expect(getFindResults().stale).toBe(false);
  });

  it("keeps a superseded semantic result marked stale and never repeats a replacement",()=>{
    const old=beginReferenceSearch("References to symbol");
    markFindResultsStale();
    completeReferenceSearch(old.id,"/w",[{path:"/w/a.rs",line:1,column:1,text:"symbol",ranges:[[0,6]]}]);
    expect(getFindResults().stale).toBe(true);
    expect(refreshFindResults("/w",[])).toBe(false);
    const fresh=beginReferenceSearch("References to symbol");
    completeReferenceSearch(fresh.id,"/w",[]);
    expect(getFindResults().stale).toBe(false);
    showReplaceResults("Replace all","/w",{documents:[],files:[{path:"/w/a.rs",count:2}],total:2,errors:[]});
    markFindResultsStale();
    expect(refreshFindResults("/w",[])).toBe(false);
    expect(getFindResults().replacedTotal).toBe(2);
    expect(getFindResults().stale).toBe(false);
  });
});
