import { acceptCompletion, autocompletion, completionStatus, type CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { Facet, Prec, type EditorState, type Extension, type Text } from "@codemirror/state";
import { EditorView, hoverTooltip, keymap, ViewPlugin } from "@codemirror/view";
import { t } from "../infra/i18n/i18n";
import { beginReferenceSearch, completeReferenceSearch, failReferenceSearch, type ReferenceHit } from "../search/findStore";
import { openFile, type FileOpenRequest } from "../documents/fileOpenBus";
import { positionCompletionPane } from "./completionPlacement";
import { completionOptionClass, completionOptionDetail } from "./completionPresentation";
import { hoverDocumentation } from "./hoverDocumentation";
import type { DeclarationSource } from "./documentationSymbol";
import type { LspMarkup } from "./convert";
import type { DocumentSymbolProvider } from "./documentSymbols";
import type { HierarchyDirection } from "./hierarchy";
import { hierarchyAnchor, mapHierarchyAnchor, type HierarchyAnchor } from "./hierarchyAnchor";
import { hierarchyDockAvailable, openDockHierarchy, type DockHierarchyRequest } from "./hierarchyDockStore";
import { languageSymbols, resolvedSymbolAt, symbolDefinitionAt, symbolHoverAt } from "./languageSymbols";
import { signatureHelp, type LanguageSignature, type SignatureRequest } from "./signatureHelp";
import { messageDialog } from "../widgets/Dialog";
import type { RenamePreparation } from "./rename";
import { inlineRename, inlineRenameActive, openInlineRename } from "./renamePrompt";
import { openDockRename } from "./renameDockStore";
import { errorText } from "../infra/i18n";
import { reportError } from "../output/reportError";
import type { LanguageCodeAction } from "./codeActions";
import { codeActionMenu, closeCodeActionMenu, openCodeActionMenu } from "./codeActionMenu";
import { invalidateOnTypeFormatting, refinedSourceChanges } from "./sourceEdits";
import "./lsp.css";

export interface LanguageRequest {
  readonly view: EditorView;
  readonly offset: number;
  readonly text: string;
}

export interface CodeActionRequest extends LanguageRequest { readonly from: number; readonly to: number; }

export interface ReferenceRequest extends LanguageRequest {
  readonly includeDeclaration: boolean;
  readonly signal: AbortSignal;
}

export interface CompletionRequest extends LanguageRequest {
  readonly wordStart: number;
  readonly explicit: boolean;
  readonly trigger?: string;
  readonly signal: AbortSignal;
}

export interface LanguageHover {
  from: number;
  to?: number;
  contents: LspMarkup | LspMarkup[];
  location?: string;
  source?: DeclarationSource;
}

export type LanguageDefinition = { open: FileOpenRequest } | { from: number; to: number } | { locations: { root: string; hits: ReferenceHit[] }; caption: string };

export interface LanguageIntelligenceProvider {
  /** Character sequences that request completion even without an identifier. */
  readonly triggers?: readonly string[];
  complete?(request: CompletionRequest): Promise<CompletionResult | null>;
  readonly signatureTriggers?: readonly string[];
  signatures?(request: SignatureRequest): Promise<LanguageSignature | null>;
  hover?(request: LanguageRequest): Promise<LanguageHover | null>;
  definition?(request: LanguageRequest): Promise<LanguageDefinition | undefined>;
  typeDefinition?(request: LanguageRequest): Promise<LanguageDefinition | undefined>;
  implementation?(request: LanguageRequest): Promise<LanguageDefinition | undefined>;
  supportsHierarchy?(direction: HierarchyDirection): boolean;
  hierarchy?(request: LanguageRequest, direction: HierarchyDirection): DockHierarchyRequest | undefined;
  codeActions?(request: CodeActionRequest): Promise<readonly LanguageCodeAction[]>;
  prepareRename?(request: LanguageRequest): Promise<RenamePreparation | null>;
  documentSymbols?: DocumentSymbolProvider;
  references?(request: ReferenceRequest): Promise<{ root: string; hits: ReferenceHit[] } | undefined>;
  format?(request: LanguageRequest & { range?: { from: number; to: number } }): Promise<readonly LanguageTextEdit[] | undefined>;
  formatSelection?: boolean;
  formatDocument?: boolean;
}

export interface LanguageTextEdit { from: number; to: number; insert: string }

const identifierBefore = /[\p{Alphabetic}\p{Mark}\p{Number}_$]+$/u;

type Providers = readonly LanguageIntelligenceProvider[];

export function languageCompletionSource(provider: LanguageIntelligenceProvider) {
  return completionSource(() => [provider]);
}

function completionSource(providers: (state: EditorState) => Providers) {
  return async (context: CompletionContext): Promise<CompletionResult | null> => {
    const { state, view, pos } = context;
    if (!view || state.readOnly) return null;
    const available = providers(state);
    const registrations = state.facet(registry);
    const word = context.matchBefore(identifierBefore);
    const before = state.doc.sliceString(state.doc.lineAt(pos).from, pos);
    const cancellation = new AbortController();
    const stale = () => context.aborted || cancellation.signal.aborted || view.state.doc !== state.doc
      || view.state.facet(registry) !== registrations;
    context.addEventListener("abort", () => cancellation.abort(), { onDocChange: true });
    let source: string | undefined;
    for (const provider of available) {
      if (stale()) return null;
      const trigger = provider.triggers?.find((value) => before.endsWith(value));
      if (!provider.complete || (!context.explicit && !word && !trigger)) continue;
      const result = await provider.complete({
        view, offset: pos, text: source ??= state.doc.toString(),
        wordStart: word?.from ?? pos, explicit: context.explicit, trigger, signal: cancellation.signal,
      }).catch(() => null);
      if (stale()) return null;
      if (!result?.options.length) continue;
      const to = result.to ?? pos;
      if (Number.isSafeInteger(result.from) && Number.isSafeInteger(to)
          && 0 <= result.from && result.from <= pos && pos <= to && to <= state.doc.length) return result;
    }
    return null;
  };
}

function applyDefinition(view: EditorView, definition: LanguageDefinition) {
  if ("open" in definition) openFile(definition.open);
  else if ("locations" in definition) {
    const { id } = beginReferenceSearch(definition.caption, "locations");
    completeReferenceSearch(id, definition.locations.root, definition.locations.hits);
  } else view.dispatch({
    selection: { anchor: definition.from, head: definition.to },
    effects: EditorView.scrollIntoView(definition.from, { y: "center" }),
  });
}

const linking = ViewPlugin.fromClass(class {
  constructor(readonly view: EditorView) {}
  show(active: boolean) { this.view.dom.classList.toggle("cm-language-linking", active); }
  destroy() { this.show(false); }
});

interface Registration {
  provider: LanguageIntelligenceProvider;
  shiftClick: boolean;
}

// One CodeMirror UI per view, regardless of how many analyzers are attached.
// CodeMirror precedence orders providers; a provider can decline a request.
const registry = Facet.define<Registration>({ enables: () => sharedLanguageIntelligence() });

/** Register a provider on the editor's one language intelligence UI. */
export function languageIntelligence(
  provider: LanguageIntelligenceProvider = {}, { shiftClick = false }: { shiftClick?: boolean } = {},
): Extension {
  return registry.of({ provider, shiftClick });
}

/** The active analyzer's document structure provider, independent of language. */
export function documentSymbolProvider(view: EditorView): DocumentSymbolProvider | undefined {
  return view.state.facet(registry).find(({ provider }) => provider.documentSymbols)?.provider.documentSymbols;
}

/** Find references is a common editor action, regardless of the analyzer. */
export function canFindReferences(view: EditorView): boolean {
  return view.state.facet(registry).some(({ provider }) => !!provider.references);
}

const referenceAnchors = new WeakMap<EditorView,{anchor:HierarchyAnchor|undefined;doc:Text}>();
export function findReferences(view: EditorView, offset = view.state.selection.main.head, includeDeclaration = true): boolean {
  return findReferencesAt(view,offset,includeDeclaration,false);
}
function findReferencesAt(view: EditorView, offset: number, includeDeclaration: boolean, preservePanel: boolean): boolean {
  const registrations = view.state.facet(registry);
  if (!canFindReferences(view)) return false;
  const doc = view.state.doc;
  const word = view.state.wordAt(offset);
  const caption = word ? t("References to {symbol}", { symbol: doc.sliceString(word.from, word.to) }) : t("Find All References");
  const watch={anchor:hierarchyAnchor(view.state,offset),doc};
  referenceAnchors.set(view,watch);
  const refresh=()=>{
    if(!view.dom.isConnected || view.state.facet(registry)!==registrations || referenceAnchors.get(view)!==watch || !watch.anchor)return false;
    return findReferencesAt(view,watch.anchor.offset,includeDeclaration,true);
  };
  const { id, signal } = beginReferenceSearch(caption,undefined,refresh,preservePanel);
  const input = { view, offset, text: doc.toString(), signal, includeDeclaration };
  const stale = () => view.state.doc !== doc || !view.dom.isConnected || view.state.facet(registry) !== registrations;
  void (async () => {
    for (const { provider } of registrations) {
      if (signal.aborted) return;
      if (!provider.references) continue;
      try {
        const result = await provider.references(input);
        if (signal.aborted) return;
        if (stale()) { failReferenceSearch(id, t("Source changed; repeat the reference search.")); return; }
        if (result) { completeReferenceSearch(id, result.root, result.hits); return; }
      } catch {
        if (stale()) { failReferenceSearch(id, t("Source changed; repeat the reference search.")); return; }
      }
    }
    if (!signal.aborted) failReferenceSearch(id, t("The language server did not return references."));
  })();
  return true;
}

/** F2 uses the same server-driven rename action for every language. No text
 * is modified until the entire edit has been validated against its snapshots. */
export function canRenameSymbol(view: EditorView): boolean {
  return !view.state.readOnly && view.state.facet(registry).some(({ provider }) => !!provider.prepareRename);
}

const pendingRenames = new WeakSet<EditorView>();
export function renameSymbol(view: EditorView, offset = view.state.selection.main.head): boolean {
  if (!canRenameSymbol(view)) return false;
  if (inlineRenameActive(view) || pendingRenames.has(view)) return true;
  pendingRenames.add(view);
  const doc = view.state.doc, registrations = view.state.facet(registry);
  const current = () => view.state.doc === doc && view.dom.isConnected && !view.state.readOnly && view.state.facet(registry) === registrations;
  void (async () => {
    try {
      for (const { provider } of registrations) {
        const prepared = await provider.prepareRename?.({ view, offset, text: doc.toString() });
        if (!current()) throw new Error(t("Source changed; repeat the rename."));
        if (!prepared) continue;
        const valid = () => current() && (prepared.current?.() ?? true);
        const rename = async (newName: string) => {
          if (!valid()) throw new Error(t("Source changed; repeat the rename."));
          const edits = await prepared.rename(newName);
          if (!valid()) throw new Error(t("Source changed; repeat the rename."));
          return edits;
        };
        if(!openDockRename({view,placeholder:prepared.placeholder,current:valid,request:rename})) {
          openInlineRename(view,offset,prepared.placeholder,valid,rename);
        }
        return;
      }
      throw new Error(t("The selected symbol cannot be renamed."));
    } catch (error) {
      await messageDialog({ title: t("Rename Symbol"), message: errorText(error) });
    } finally { pendingRenames.delete(view); }
  })();
  return true;
}

/** Common editor actions consume the registered providers, never language IDs. */
const actionRequests=new WeakMap<EditorView,object>();
export function cancelCodeActions(view: EditorView) { actionRequests.delete(view); closeCodeActionMenu(view); }
export function canCodeActions(view:EditorView):boolean {
  return !view.state.readOnly&&view.state.facet(registry).some(({provider})=>!!provider.codeActions);
}
export function showCodeActions(view:EditorView,offset=view.state.selection.main.head):boolean {
  return showCodeActionsAt(view, offset);
}
export function showCodeActionsAt(view:EditorView,offset:number,anchor?:{x:number;y:number}):boolean {
  if(!canCodeActions(view)||inlineRenameActive(view)||pendingRenames.has(view))return false;
  closeCodeActionMenu(view);
  const request={}, {doc,selection}=view.state,registrations=view.state.facet(registry);
  actionRequests.set(view,request);
  const current=()=>actionRequests.get(view)===request&&view.state.doc===doc&&view.state.selection.eq(selection)&&view.dom.isConnected&&!view.state.readOnly&&view.state.facet(registry)===registrations;
  const selected=selection.main,within=selected.from<=offset&&offset<=selected.to;
  const input={view,offset,text:doc.toString(),from:within?selected.from:offset,to:within?selected.to:offset};
  // The full context menu opens immediately. Its Quick Actions submenu is
  // updated in place; moving focus into that menu is not a stale request.
  openCodeActionMenu(view,offset,[],current,anchor,true);
  void(async()=>{
    try{
      for(const {provider} of registrations){
        if(!current())return;
        const actions=await provider.codeActions?.(input);
        if(!current())return;
        if(actions?.length){openCodeActionMenu(view,offset,actions,current,anchor);return;}
      }
      if(current())openCodeActionMenu(view,offset,[],current,anchor);
    }catch(error){if(current()){openCodeActionMenu(view,offset,[],current,anchor);reportError(errorText(error));}}
  })();
  return true;
}

export function canGoToDefinition(view: EditorView, position = view.state.selection.main.head): boolean {
  return !!symbolDefinitionAt(view, position, true) || view.state.facet(registry).some(({provider})=>!!provider.definition);
}
export function canComplete(view: EditorView): boolean {
  return !view.state.readOnly && view.state.facet(registry).some(({provider})=>!!provider.complete);
}
export function canShowSignature(view: EditorView): boolean {
  return view.state.facet(registry).some(({provider})=>!!provider.signatures);
}
export function canFormat(view: EditorView, selection=false): boolean {
  return !view.state.readOnly && view.state.facet(registry).some(({provider})=>!!provider.format&&(selection?provider.formatSelection:provider.formatDocument!==false));
}
export type FormattingResult = "applied" | "unchanged" | "unavailable" | "stale";
export async function formatLanguageDocument(view: EditorView, selection=false): Promise<FormattingResult> {
  const {doc,selection:before}=view.state,registrations=view.state.facet(registry);
  if(!canFormat(view,selection)||selection&&before.main.empty)return "unavailable";
  invalidateOnTypeFormatting(view);
  const current=()=>view.dom.isConnected&&!view.state.readOnly&&view.state.doc===doc&&view.state.facet(registry)===registrations;
  for(const {provider} of registrations){
    if(!provider.format||(selection?!provider.formatSelection:provider.formatDocument===false))continue;
    const edits=await provider.format({view,offset:before.main.head,text:doc.toString(),range:selection?{from:before.main.from,to:before.main.to}:undefined});
    if(!current())return "stale";
    if(!edits)continue;
    const ordered=[...edits].sort((a,b)=>a.from-b.from||a.to-b.to);
    if(ordered.some((edit,i)=>!Number.isSafeInteger(edit.from)||!Number.isSafeInteger(edit.to)||edit.from<0||edit.from>edit.to||edit.to>doc.length||typeof edit.insert!=="string"||(i>0&&ordered[i-1].to>edit.from)))
      throw new Error(t("Invalid formatting edits."));
    const changes=refinedSourceChanges(view.state,ordered);
    if(changes.empty)return "unchanged";
    const scroll=view.scrollSnapshot().map(changes);
    view.dispatch({changes,effects:scroll?[scroll]:[],userEvent:"input.format"});
    return "applied";
  }
  return "unavailable";
}

// A slow reply must never steal the cursor after another navigation request.
const definitionRequests = new WeakMap<EditorView, object>();
type NavigationKind = "definition" | "typeDefinition" | "implementation";
export function canGoToTypeDefinition(view: EditorView): boolean {
  return view.state.facet(registry).some(({ provider }) => !!provider.typeDefinition);
}
export function canGoToImplementation(view: EditorView): boolean {
  return view.state.facet(registry).some(({ provider }) => !!provider.implementation);
}
export function canShowHierarchy(view: EditorView, direction: HierarchyDirection): boolean {
  return hierarchyDockAvailable() && view.state.facet(registry).some(({ provider }) =>
    !!provider.hierarchy && provider.supportsHierarchy?.(direction) === true);
}
export function showHierarchy(view: EditorView, direction: HierarchyDirection, offset = view.state.selection.main.head): boolean {
  if (!canShowHierarchy(view, direction)) return false;
  const input = { view, offset, text: view.state.doc.toString() };
  for (const { provider } of view.state.facet(registry)) {
    if (!provider.supportsHierarchy?.(direction)) continue;
    const request = provider.hierarchy?.(input, direction);
    if (request && openDockHierarchy(request)) return true;
  }
  return false;
}
export function goToTypeDefinition(view: EditorView, position = view.state.selection.main.head): boolean {
  return navigate(view, "typeDefinition", position);
}
export function goToImplementation(view: EditorView, position = view.state.selection.main.head): boolean {
  return navigate(view, "implementation", position);
}
export function goToDefinition(view: EditorView, position = view.state.selection.main.head, keyboard = true): boolean {
  return navigate(view, "definition", position, keyboard);
}

function navigate(view: EditorView, kind: NavigationKind, position: number, keyboard = true): boolean {
  const request = {};
  definitionRequests.set(view, request);
  const cached = kind === "definition" ? symbolDefinitionAt(view, position, keyboard) : undefined;
  if (cached) {
    applyDefinition(view, cached);
    return true;
  }
  const registrations = view.state.facet(registry);
  if (!registrations.some(({ provider }) => provider[kind])) return false;
  const { doc, selection } = view.state;
  const input = { view, offset: position, text: doc.toString() };
  const current = () => definitionRequests.get(view) === request && view.state.doc === doc
    && view.state.selection.eq(selection) && view.dom.isConnected && view.state.facet(registry) === registrations;
  void (async () => {
    for (const { provider } of registrations) {
      if (!current()) return;
      const result = await provider[kind]?.(input).catch(() => undefined);
      if (!current()) return;
      if (result) {
        applyDefinition(view, result);
        return;
      }
    }
  })();
  return true;
}

function sharedLanguageIntelligence(): Extension {
  const hasShiftClick = (view: EditorView) => view.state.facet(registry).some((entry) => entry.shiftClick);
  const request = (view: EditorView, offset: number): LanguageRequest =>
    ({ view, offset, text: view.state.doc.toString() });
  const hover = hoverTooltip(async (view, pos, side) => {
    const doc = view.state.doc;
    const at = side < 0 && pos > 0 ? pos - 1 : pos;
    let hit = symbolHoverAt(view, at);
    const registrations = view.state.facet(registry);
    if (!hit) {
      const input = request(view, pos);
      for (const { provider } of registrations) {
        hit = await provider.hover?.(input).catch(() => null) ?? undefined;
        if (view.state.doc !== doc || view.state.facet(registry) !== registrations) return null;
        if (hit) break;
      }
    }
    if (!hit || view.state.doc !== doc) return null;
    return {
      pos: hit.from, end: hit.to, above: true,
      create: () => {
        const symbol = resolvedSymbolAt(view.state, at);
        const dom = hoverDocumentation(hit.contents, view.state,
          symbol ? { ...symbol, source: hit.source ?? { state: view.state, offset: symbol.from } } : undefined);
        if (hit.location) {
          const location = dom.appendChild(document.createElement("small"));
          location.className = "cm-language-hover-location";
          location.textContent = hit.location;
        }
        return { dom };
      },
    };
  });

  return [
    languageSymbols,
    inlineRename,
    codeActionMenu,
    EditorView.updateListener.of(update=>{
      const watch=referenceAnchors.get(update.view);
      if(!update.docChanged||!watch||watch.doc!==update.startState.doc)return;
      if(watch.anchor)watch.anchor=mapHierarchyAnchor(watch.anchor,update.changes,update.state);
      watch.doc=update.state.doc;
    }),
    autocompletion({
      override: [completionSource((state) => state.facet(registry).map(({ provider }) => provider))],
      positionInfo: positionCompletionPane,
      optionClass: completionOptionClass,
      addToOptions: [{ render: completionOptionDetail, position: 81 }],
    }),
    hover,
    signatureHelp((state) => state.facet(registry)),
    linking,
    Prec.highest(keymap.of([{ key: "Tab", run: (view) =>
      completionStatus(view.state) === "active" && acceptCompletion(view),
    }])),
    keymap.of([
      { key: "F2", run: renameSymbol },
      { key: "Mod-.", run: showCodeActions },
      { key: "Mod-r Mod-r", run: renameSymbol },
      { key: "F12", run: (view) => goToDefinition(view) },
      { key: "Mod-F12", run: goToImplementation },
      { key: "Shift-F12", run: findReferences },
      { key: "Mod-k Mod-t", run: view => showHierarchy(view,"callers") },
      { key: "Shift-Alt-f", run: view => {
        if(!canFormat(view))return false;
        void formatLanguageDocument(view).catch(error=>reportError(errorText(error)));
        return true;
      } },
    ]),
    EditorView.domEventHandlers({
      keydown: (event, view) => { if (hasShiftClick(view) && event.key === "Shift") view.plugin(linking)?.show(true); },
      keyup: (event, view) => { if (event.key === "Shift") view.plugin(linking)?.show(false); },
      blur: (_event, view) => { view.plugin(linking)?.show(false); },
      mousemove: (event, view) => { view.plugin(linking)?.show(event.ctrlKey || event.metaKey || (hasShiftClick(view) && event.shiftKey)); },
      mousedown: (event, view) => {
        if (event.target instanceof Element && event.target.closest(".sp-doc-link")) return false;
        const shift = hasShiftClick(view) && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey;
        if (!(event.ctrlKey || event.metaKey || shift) || event.button !== 0) return false;
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
        if (pos === null || (shift && view.state.facet(registry).some(({ provider }) => provider.definition) && view.state.wordAt(pos) === null) || !goToDefinition(view, pos, false)) return false;
        event.preventDefault();
        return true;
      },
    }),
    EditorView.theme({
      "&.cm-language-linking .cm-language-definition:hover": { cursor: "pointer", textDecoration: "underline" },
      ".cm-language-hover-location": { display: "block", opacity: "0.75", marginTop: "0.5em" },
    }),
  ];
}
