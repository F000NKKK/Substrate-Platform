import { createElement } from "react";
import { IconAlphabetical,IconArrowDown,IconArrowLeft,IconArrowRight,IconArrowUp,IconClipboard,IconCode,IconComment,IconCut,IconFiles,IconFormat,IconHierarchy,IconInfo,IconLightbulb,IconLink,IconLocate,IconPuzzle,IconRenameSymbol,IconRedo,IconReplace,IconSearch,IconTrash,IconUndo } from "../../../infra/icons";
import { startCompletion } from "@codemirror/autocomplete";
import { forEachDiagnostic } from "@codemirror/lint";
import { runScopeHandlers, type EditorView } from "@codemirror/view";
import { t } from "../../../infra/i18n";
import { reportError } from "../../../output/reportError";
import { canShowHierarchy, showHierarchy, canCodeActions, canComplete, canFindReferences, canFormat, canGoToDefinition, canGoToTypeDefinition, canGoToImplementation, canRenameSymbol, canShowSignature, findReferences, formatLanguageDocument, goToDefinition, goToTypeDefinition, goToImplementation, renameSymbol } from "../../../lsp/languageIntelligence";
import type { ContextMenuItem } from "../../ContextMenu";
import {
  editorCanRedo,editorCanToggleComment,editorCanUndo,editorChangeCase,editorCommentSelection,editorCopy,
  editorCut,editorFind,editorGoToLine,editorHasSelection,editorPaste,editorRedo,editorReplace,editorSelectAll,
  editorUndo,editorUncommentSelection,
} from "./editorCommands";

/** Shared Visual Studio-style text editor commands. The product can add
 * debugger or other document actions; language operations derive solely
 * from the current registered analyzer's capabilities. */
export function editorContextMenuItems(view:EditorView,pos:number,hostItems:ContextMenuItem[]=[],quickActions?:ContextMenuItem[],openQuickActions=false):ContextMenuItem[]{
  const doc=view.state.doc,readOnly=view.state.readOnly,selected=editorHasSelection(view);
  const action=(run:()=>void|Promise<void>)=>()=>{
    if(!view.dom.isConnected||view.state.doc!==doc)return;
    view.focus();
    try{void Promise.resolve(run()).catch(error=>reportError(String(error)));}
    catch(error){reportError(String(error));}
  };
  const fixes:ContextMenuItem[]=[];
  if(!readOnly)forEachDiagnostic(view.state,(diagnostic,from,to)=>{
    if(pos<from||pos>to)return;
    for(const fix of diagnostic.actions??[])fixes.push({label:fix.name,onSelect:action(()=>fix.apply(view,from,to))});
  });
  const supported=canCodeActions(view);
  const available=supported||fixes.length>0;
  const commands:ContextMenuItem[]=[
    ...(supported&&fixes.length?[{label:t("Diagnostic Fixes"),icon:createElement(IconLightbulb,{size:15,className:"sp-quick-action-icon"}),submenu:fixes}]:[]),
    {label:t("Quick Actions and Refactorings"),icon:createElement(IconLightbulb,{size:15,className:"sp-quick-action-icon"}),shortcut:"Ctrl+.",disabled:!available,
      submenu:supported?quickActions??[{label:t("No available code actions."),disabled:true}]:fixes,
      initiallyOpen:available&&openQuickActions},
    {label:t("Go To Definition"),icon:createElement(IconArrowRight,{size:15}),shortcut:"F12",disabled:!canGoToDefinition(view,pos),onSelect:action(()=>{goToDefinition(view,pos);})},
    {label:t("Go To Type Definition"),icon:createElement(IconLocate,{size:15}),disabled:!canGoToTypeDefinition(view),onSelect:action(()=>{goToTypeDefinition(view,pos);})},
    {label:t("Go To Implementation"),icon:createElement(IconPuzzle,{size:15}),shortcut:"Ctrl+F12",disabled:!canGoToImplementation(view),onSelect:action(()=>{goToImplementation(view,pos);})},
    {label:t("Call Hierarchy"),icon:createElement(IconHierarchy,{size:15}),disabled:!canShowHierarchy(view,"callers")&&!canShowHierarchy(view,"callees"),submenu:[
      {label:t("Incoming Calls"),icon:createElement(IconArrowLeft,{size:15}),disabled:!canShowHierarchy(view,"callers"),onSelect:action(()=>{showHierarchy(view,"callers",pos);})},
      {label:t("Outgoing Calls"),icon:createElement(IconArrowRight,{size:15}),disabled:!canShowHierarchy(view,"callees"),onSelect:action(()=>{showHierarchy(view,"callees",pos);})},
    ]},
    {label:t("Type Hierarchy"),icon:createElement(IconHierarchy,{size:15}),disabled:!canShowHierarchy(view,"supertypes")&&!canShowHierarchy(view,"subtypes"),submenu:[
      {label:t("Supertypes"),icon:createElement(IconArrowUp,{size:15}),disabled:!canShowHierarchy(view,"supertypes"),onSelect:action(()=>{showHierarchy(view,"supertypes",pos);})},
      {label:t("Subtypes"),icon:createElement(IconArrowDown,{size:15}),disabled:!canShowHierarchy(view,"subtypes"),onSelect:action(()=>{showHierarchy(view,"subtypes",pos);})},
    ]},
    {label:t("Find All References"),icon:createElement(IconLink,{size:15}),shortcut:"Shift+F12",disabled:!canFindReferences(view),onSelect:action(()=>{findReferences(view,pos);})},
    {label:t("Rename Symbol"),icon:createElement(IconRenameSymbol,{size:15}),shortcut:"F2",disabled:!canRenameSymbol(view),onSelect:action(()=>{renameSymbol(view,pos);})},
    {label:t("Complete Word"),icon:createElement(IconCode,{size:15}),shortcut:"Ctrl+Space",separatorBefore:true,disabled:!canComplete(view),onSelect:action(()=>{startCompletion(view);})},
    {label:t("Parameter Info"),icon:createElement(IconInfo,{size:15}),shortcut:"Ctrl+Shift+Space",disabled:!canShowSignature(view),onSelect:action(()=>{
      runScopeHandlers(view,new KeyboardEvent("keydown",{key:" ",code:"Space",ctrlKey:true,shiftKey:true}),"editor");
    })},
    {label:t("Format Document"),icon:createElement(IconFormat,{size:15}),shortcut:"Shift+Alt+F",disabled:!canFormat(view),onSelect:action(async()=>{await formatLanguageDocument(view);})},
    {label:t("Format Selection"),icon:createElement(IconFormat,{size:15}),disabled:!selected||!canFormat(view,true),onSelect:action(async()=>{await formatLanguageDocument(view,true);})},
    {label:t("Comment Selection"),icon:createElement(IconComment,{size:15}),shortcut:"Ctrl+K Ctrl+C",disabled:readOnly||!editorCanToggleComment(view),onSelect:action(()=>editorCommentSelection(view))},
    {label:t("Uncomment Selection"),icon:createElement(IconComment,{size:15}),shortcut:"Ctrl+K Ctrl+U",disabled:readOnly||!editorCanToggleComment(view),onSelect:action(()=>editorUncommentSelection(view))},
    {label:t("Go To Line"),icon:createElement(IconLocate,{size:15}),shortcut:"Ctrl+G",separatorBefore:true,onSelect:action(()=>editorGoToLine(view))},
    {label:t("Find..."),icon:createElement(IconSearch,{size:15}),shortcut:"Ctrl+F",onSelect:action(()=>editorFind(view))},
    {label:t("Replace..."),icon:createElement(IconReplace,{size:15}),shortcut:"Ctrl+H",disabled:readOnly,onSelect:action(()=>editorReplace(view))},
    ...hostItems.map((item,i)=>i===0?{...item,separatorBefore:true}:item),
    {label:t("Undo"),icon:createElement(IconUndo,{size:15}),shortcut:"Ctrl+Z",separatorBefore:true,disabled:readOnly||!editorCanUndo(view),onSelect:action(()=>editorUndo(view))},
    {label:t("Redo"),icon:createElement(IconRedo,{size:15}),shortcut:"Ctrl+Y",disabled:readOnly||!editorCanRedo(view),onSelect:action(()=>editorRedo(view))},
    {label:t("Cut"),icon:createElement(IconCut,{size:15}),shortcut:"Ctrl+X",separatorBefore:true,disabled:readOnly||!selected,onSelect:action(()=>editorCut(view))},
    {label:t("Copy"),icon:createElement(IconFiles,{size:15}),shortcut:"Ctrl+C",disabled:!selected,onSelect:action(()=>editorCopy(view))},
    {label:t("Paste"),icon:createElement(IconClipboard,{size:15}),shortcut:"Ctrl+V",disabled:readOnly,onSelect:action(()=>editorPaste(view))},
    {label:t("Delete"),icon:createElement(IconTrash,{size:15}),shortcut:"Delete",disabled:readOnly||!selected,onSelect:action(()=>{view.dispatch(view.state.replaceSelection(""),{userEvent:"delete.selection"});})},
    {label:t("Select All"),icon:createElement(IconFiles,{size:15}),shortcut:"Ctrl+A",onSelect:action(()=>editorSelectAll(view))},
    {label:t("Change Case"),icon:createElement(IconAlphabetical,{size:15}),disabled:readOnly||!selected,submenu:[
      {label:t("Uppercase"),icon:createElement(IconAlphabetical,{size:15}),shortcut:"Ctrl+Shift+U",onSelect:action(()=>editorChangeCase(view,true))},
      {label:t("Lowercase"),icon:createElement(IconAlphabetical,{size:15}),shortcut:"Ctrl+U",onSelect:action(()=>editorChangeCase(view,false))},
    ]},
  ];
  return commands;
}
