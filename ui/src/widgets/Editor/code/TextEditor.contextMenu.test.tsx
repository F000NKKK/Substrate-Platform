import { act,createElement } from "react";
import { createRoot } from "react-dom/client";
import { runScopeHandlers, type EditorView } from "@codemirror/view";
import { expect,it,vi } from "vitest";
import { ThemeProvider } from "../../../infra/theme";
import { languageIntelligence } from "../../../lsp/languageIntelligence";
import { getDockHierarchy, registerHierarchyDock } from "../../../lsp/hierarchyDockStore";
import type { HierarchyDirection } from "../../../lsp/hierarchy";
import { TextEditor,type TextEditorProps } from "./TextEditor";

async function mount(props:Partial<TextEditorProps>={}){
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const parent=document.body.appendChild(document.createElement("div")),root=createRoot(parent);
  let view!:EditorView;
  await act(async()=>root.render(createElement(ThemeProvider,null,createElement(TextEditor,{
    path:"/workspace/context-menu.example",content:"one two",onChange(){},...props,onViewReady:value=>{view=value;},
  }))));
  view.focus=vi.fn();
  const get=(name:string)=>[...document.querySelectorAll<HTMLButtonElement>(".sp-contextmenu [role^=menuitem], .sp-contextmenu-submenu [role^=menuitem]")].find(button=>button.querySelector(".sp-contextmenu-label")?.textContent===name)!;
  const open=async(pos:number)=>{
    view.posAtCoords=vi.fn(()=>pos);
    const event=new MouseEvent("contextmenu",{bubbles:true,cancelable:true,button:2,clientX:40,clientY:50});
    await act(async()=>view.contentDOM.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
  };
  return {view,get,open,async close(){await act(async()=>root.unmount());parent.remove();}};
}

it("replaces the native menu, preserves a right-clicked selection, and runs editor commands",async()=>{
  const copied=vi.fn(async()=>{});
  const old=Object.getOwnPropertyDescriptor(navigator,"clipboard");
  Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:copied}});
  const m=await mount();
  try{
    m.view.dispatch({selection:{anchor:0,head:3}});
    await m.open(1);
    expect(m.view.state.selection.main.from).toBe(0);
    expect(m.view.state.selection.main.to).toBe(3);
    expect(m.get("Quick Actions and Refactorings").disabled).toBe(true);
    expect(m.get("Go To Definition").disabled).toBe(true);
    expect(m.get("Go To Type Definition").disabled).toBe(true);
    expect(m.get("Go To Implementation").disabled).toBe(true);
    expect(m.get("Copy").disabled).toBe(false);
    await act(async()=>m.get("Copy").click());
    expect(copied).toHaveBeenCalledWith("one");
    expect(document.querySelector(".sp-contextmenu")).toBeNull();
    await m.open(5);
    expect(m.view.state.selection.main.head).toBe(5);
    expect(m.get("Cut").disabled).toBe(true);
    await act(async()=>m.get("Select All").click());
    expect(m.view.state.selection.main.to).toBe(7);
  }finally{await m.close();if(old)Object.defineProperty(navigator,"clipboard",old);else Reflect.deleteProperty(navigator,"clipboard");}
});

it("uses the current analyzer's capabilities and appends host actions",async()=>{
  const definition=vi.fn(async()=>({from:0,to:3}));
  const typeDefinition=vi.fn(async()=>({from:4,to:7}));
  const format=vi.fn(async()=>[{from:0,to:3,insert:"ONE"}]);
  const host=vi.fn();
  const m=await mount({extensions:[languageIntelligence({definition,typeDefinition,format})],contextMenu:()=>[{label:"Host action",onSelect:host}]});
  try{
    await m.open(5);
    expect(m.get("Go To Definition").disabled).toBe(false);
    expect(m.get("Go To Type Definition").disabled).toBe(false);
    expect(m.get("Go To Implementation").disabled).toBe(true);
    expect(m.get("Find All References").disabled).toBe(true);
    expect(m.get("Format Document").disabled).toBe(false);
    await act(async()=>m.get("Go To Definition").click());
    expect(definition).toHaveBeenCalledWith(expect.objectContaining({offset:5}));
    await m.open(1);
    await act(async()=>m.get("Go To Type Definition").click());
    expect(typeDefinition).toHaveBeenCalledWith(expect.objectContaining({offset:1}));
    await m.open(1);
    await act(async()=>m.get("Format Document").click());
    expect(m.view.state.doc.toString()).toBe("ONE two");
    await m.open(1);
    await act(async()=>m.get("Host action").click());
    expect(host).toHaveBeenCalledOnce();
  }finally{await m.close();}
});

it("supports keyboard context menu and disables mutations in a read-only document",async()=>{
  const m=await mount({readOnly:true});
  try{
    m.view.dispatch({selection:{anchor:0,head:3}});
    m.view.focus();
    m.view.coordsAtPos=vi.fn(()=>({left:30,right:31,top:15,bottom:29}));
    await act(async()=>m.view.contentDOM.dispatchEvent(new KeyboardEvent("keydown",{key:"F10",shiftKey:true,bubbles:true,cancelable:true})));
    expect(document.querySelector(".sp-contextmenu")).not.toBeNull();
    expect(m.get("Cut").disabled).toBe(true);
    expect(m.get("Paste").disabled).toBe(true);
    expect(m.get("Copy").disabled).toBe(false);
    const focused=document.activeElement;
    await act(async()=>focused?.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowDown",bubbles:true,cancelable:true})));
    expect(document.activeElement).not.toBe(focused);
    await act(async()=>window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true})));
    expect(document.querySelector(".sp-contextmenu")).toBeNull();
  }finally{await m.close();}
});

it("uses the same standard context menu for dynamic quick actions and Ctrl+.",async()=>{
  const extract=vi.fn(async()=>{}),fix=vi.fn(async()=>{});
  const actions=vi.fn(async()=>[
    {title:"Extract Variable",kind:"refactor.extract",apply:extract},
    {title:"Fix it",kind:"quickfix",preferred:true,apply:fix},
  ]);
  const m=await mount({extensions:[languageIntelligence({codeActions:actions})]});
  try{
    m.view.coordsAtPos=vi.fn(()=>({left:35,right:36,top:15,bottom:29}));
    m.view.dispatch({selection:{anchor:0,head:3}});
    await m.open(1);
    await act(async()=>m.get("Quick Actions and Refactorings").click());
    expect(document.querySelectorAll(".sp-contextmenu")).toHaveLength(1);
    expect(document.querySelector(".sp-code-action-menu")).toBeNull();
    expect(m.get("Copy")).toBeDefined();
    expect(m.get("Quick Actions and Refactorings").querySelector("svg.sp-quick-action-icon")).not.toBeNull();
    expect(m.get("Extract Variable").querySelector("svg[data-code-action-icon=\"refactor.extract\"]")).not.toBeNull();
    expect(m.get("Fix it").querySelector("svg[data-code-action-icon=\"quickfix\"]")).not.toBeNull();
    expect(document.querySelectorAll(".sp-contextmenu-submenu")).toHaveLength(1);
    expect(actions).toHaveBeenCalledWith(expect.objectContaining({from:0,to:3}));
    expect(document.activeElement).toBe(m.get("Fix it"));
    await act(async()=>document.activeElement?.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowDown",bubbles:true,cancelable:true})));
    expect(document.activeElement).toBe(m.get("Extract Variable"));
    await act(async()=>m.get("Extract Variable").click());
    expect(extract).toHaveBeenCalledOnce();
    expect(document.querySelector(".sp-contextmenu")).toBeNull();
    await act(async()=>{runScopeHandlers(m.view,new KeyboardEvent("keydown",{key:".",code:"Period",ctrlKey:true,bubbles:true,cancelable:true}),"editor");});
    expect(m.get("Extract Variable")).toBeDefined();
    expect(m.get("Copy")).toBeDefined();
    expect(document.querySelectorAll(".sp-contextmenu-submenu")).toHaveLength(1);
    await act(async()=>window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true})));
    expect(document.querySelector(".sp-contextmenu")).toBeNull();
    expect(fix).not.toHaveBeenCalled();
  }finally{await m.close();}
});

it("does not replace a newer ordinary context menu with a late code action response",async()=>{
  const pending: ((value: {title:string;kind:string;apply:()=>Promise<void>}[])=>void)[]=[];
  const actions=vi.fn(()=>new Promise<{title:string;kind:string;apply:()=>Promise<void>}[]>(resolve=>{pending.push(resolve);}));
  const m=await mount({extensions:[languageIntelligence({codeActions:actions})]});
  try{
    m.view.coordsAtPos=vi.fn(()=>({left:35,right:36,top:15,bottom:29}));
    await m.open(1);
    await act(async()=>m.get("Quick Actions and Refactorings").click());
    expect(actions).toHaveBeenCalledOnce();
    await m.open(5);
    await act(async()=>pending[0]([{title:"Late",kind:"quickfix",apply:async()=>{}}]));
    expect(actions).toHaveBeenCalledTimes(2);
    await act(async()=>m.get("Quick Actions and Refactorings").click());
    await act(async()=>pending[1]([{title:"Current",kind:"quickfix",apply:async()=>{}}]));
    expect(m.get("Current")).toBeDefined();
    expect(m.get("Copy")).toBeDefined();
    expect(m.get("Late")).toBeUndefined();
    expect(document.querySelectorAll(".sp-contextmenu")).toHaveLength(1);
  }finally{await m.close();}
});

it("keeps the complete menu reachable through Ctrl+. without a ready analyzer",async()=>{
  const m=await mount();
  try{
    m.view.coordsAtPos=vi.fn(()=>({left:35,right:36,top:15,bottom:29}));
    await act(async()=>m.view.contentDOM.dispatchEvent(new KeyboardEvent("keydown",{key:".",code:"Period",ctrlKey:true,bubbles:true,cancelable:true})));
    expect(document.querySelectorAll(".sp-contextmenu")).toHaveLength(1);
    expect(m.get("Quick Actions and Refactorings").disabled).toBe(true);
    expect(m.get("Copy")).toBeDefined();
  }finally{await m.close();}
});

it("opens hierarchy directly at the selected symbol, including the Visual Studio call-hierarchy chord", async()=>{
  const detach=registerHierarchyDock();
  const hierarchy=vi.fn((_input,direction:HierarchyDirection)=>({
    direction,current:()=>true,prepare:async()=>[],expand:async()=>[],
  }));
  const m=await mount({extensions:[languageIntelligence({hierarchy,supportsHierarchy:()=>true})]});
  try {
    await m.open(5);
    expect(m.get("Call Hierarchy").getAttribute("aria-haspopup")).toBeNull();
    expect(m.get("Call Hierarchy").textContent).toContain("Ctrl+K Ctrl+T");
    await act(async()=>m.get("Call Hierarchy").click());
    expect(document.querySelector(".sp-contextmenu-submenu")).toBeNull();
    expect(hierarchy).toHaveBeenLastCalledWith(expect.objectContaining({offset:5}),"callers");
    expect(getDockHierarchy().direction).toBe("callers");
    await m.open(1);
    expect(m.get("Type Hierarchy").getAttribute("aria-haspopup")).toBeNull();
    await act(async()=>m.get("Type Hierarchy").click());
    expect(hierarchy).toHaveBeenLastCalledWith(expect.objectContaining({offset:1}),"subtypes");
    expect(getDockHierarchy().direction).toBe("subtypes");
    m.view.dispatch({selection:{anchor:4}});
    await act(async()=>{
      for(const key of ["k","t"])runScopeHandlers(m.view,new KeyboardEvent("keydown",{key,ctrlKey:true,bubbles:true,cancelable:true}),"editor");
    });
    expect(hierarchy).toHaveBeenLastCalledWith(expect.objectContaining({offset:4}),"callers");
  } finally {detach();await m.close();}
});
