import { expect,it } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { rust } from "@codemirror/lang-rust";
import { resolveEditorTheme } from "../widgets/Editor/code/editorThemes";
import { vsDarkColorScheme } from "../infra/theme/presets";
import { languageSymbols, showLanguageSymbols } from "./languageSymbols";
import { sourceFragment, renamedSymbolClass } from "./sourceFragment";

it("reuses lexical and semantic colors from the exact source document",()=>{
  const text="pub fn count() -> u32 { 1 }";
  const parent=document.body.appendChild(document.createElement("div"));
  const view=new EditorView({parent,state:EditorState.create({doc:text,extensions:[rust(),resolveEditorTheme(vsDarkColorScheme),languageSymbols]})});
  try {
    showLanguageSymbols(view,text,[{from:7,to:12,kind:"method"}]);
    const preview=document.createElement("code");
    preview.append(sourceFragment(view.state,0,text.length));
    expect(preview.textContent).toBe(text);
    expect(preview.querySelector(".cm-language-symbol-method")?.textContent).toBe("count");
    expect([...preview.querySelectorAll("span")].some(span=>span.textContent==="fn"&&!!span.className)).toBe(true);
    expect(renamedSymbolClass(view.state,7,12)).toBe("cm-language-symbol-method");
    expect(renamedSymbolClass(view.state,7,11)).toBeUndefined();
  } finally {view.destroy();}
});
