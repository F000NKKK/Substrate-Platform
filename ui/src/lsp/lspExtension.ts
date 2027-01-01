import { indentUnit } from "@codemirror/language";
import { highlightSelectionMatches } from "@codemirror/search";
import { Prec, type Extension, type Text } from "@codemirror/state";
import { ViewPlugin, type EditorView, type ViewUpdate } from "@codemirror/view";
import {
  localDefinitionOffset,
  markupText,
  toCompletions,
  toOffset,
  toOpenRequest,
  definitionLocations,
  toPosition,
  type LspCompletionItem,
  type LspDiagnostic,
  type LspCompletionResult,
  type LspHover,
  type LspDefinition,
  type LspLocation,
} from "./convert";
import { documentSymbols } from "./documentSymbols";
import { expandHierarchy, hierarchySupported, prepareHierarchy, type HierarchyDirection, type HierarchyNode } from "./hierarchy";
import { hierarchyAnchor, mapHierarchyAnchor } from "./hierarchyAnchor";
import { actionDiagnostics, actionIdentity, codeActionCandidates, resolvedActionEdit } from "./codeActions";
import { formatOnTypeEnabled, formattingGeneration, refinedSourceChanges } from "./sourceEdits";
import { closingBraceScope, confinedToBrace, typedClosingBrace } from "./braceFormatting";
import { applyRenamePlan } from "./renameApply";
import { splitResourceEdit } from "./resourceEdit";
import { openDockRename, previewDockRename } from "./renameDockStore";
import { lspFolding, showFoldingRanges } from "./foldingRanges";
import { documentHighlights, showDocumentHighlights, type LspDocumentHighlight } from "./documentHighlights";
import { syncDiagnostics } from "../widgets/Editor/gutters/diagnosticsLint";
import { languageIntelligence } from "./languageIntelligence";
import type { DeclarationSource } from "./documentationSymbol";
import { fromLspSignatureHelp, type LspSignatureHelp } from "./lspSignature";
import { invalidateLanguageSymbols, resolvedSymbolAt, showLanguageSymbols } from "./languageSymbols";
import { lspSemanticRanges, semanticLegend } from "./semanticTokens";
import { previewSemantic } from "./previewSemantic";
import { activeLspSessions, type LspSession } from "./lspSession";
import { pathFromUri, uriFromPath } from "./uri";
import { hostFiles } from "../infra/host/hostFiles";
import { referenceHits } from "./referenceResults";
import { codeLensRows, invalidateCodeLenses, showCodeLenses, type LspCodeLens } from "./codeLens";
import { inlayHints, InlayHintController } from "./inlayHints";
import { diskRenameBuffer, renamePlaceholder, renameTargets, renameWorkspaceEdit, type RenameBuffer, type RenameDocumentEdit, type WorkspaceTextHost } from "./rename";
import { fileOperationMatches, fileRenameParams, type FileMove } from "./fileOperations";
import { getEditorView, notifyEditorUpdate } from "../widgets/Editor/registry/editorRegistry";
import { t } from "../infra/i18n/i18n";
import "./lsp.css";

/** How long typing pauses before the server hears the new text. */
export const CHANGE_DEBOUNCE_MS = 300;

// The editor states already attached to this exact LSP session. Never borrow
// roles from another workspace or language server.
interface SessionView {
  uri: string;
  /** The source revision for which this server supplied semantic tokens. */
  semanticDoc?: Text;
  invalidate: () => void;
  flush: () => Promise<boolean>;
}
const sessionViews = new WeakMap<LspSession, Map<EditorView, SessionView>>();
const hierarchyEpochs = new WeakMap<LspSession, number>();
const hierarchyEpoch = (session: LspSession) => hierarchyEpochs.get(session) ?? 0;
const hierarchyChanges = new WeakMap<LspSession, Set<(update?: ViewUpdate) => void>>();
function onHierarchyChange(session: LspSession, listener: (update?: ViewUpdate) => void) {
  const listeners = hierarchyChanges.get(session) ?? new Set<(update?: ViewUpdate) => void>();
  hierarchyChanges.set(session, listeners); listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function hierarchyChanged(session: LspSession, update?: ViewUpdate) {
  hierarchyEpochs.set(session, hierarchyEpoch(session) + 1);
  hierarchyChanges.get(session)?.forEach(listener => listener(update));
}
function registerSessionView(session: LspSession, view: EditorView, path: string, invalidate: () => void, flush: () => Promise<boolean>) {
  const views = sessionViews.get(session) ?? new Map<EditorView, SessionView>();
  sessionViews.set(session, views);
  const entry: SessionView = { uri: uriFromPath(path), invalidate, flush };
  views.set(view, entry);
  hierarchyChanged(session);
  return { entry, dispose: () => { if (views.get(view) === entry) { views.delete(view); hierarchyChanged(session); } } };
}
/** Snapshot and flush all open documents before querying project-wide symbols.
 * Callers must also fence the result against the returned revision guard. */
export async function confirmedWorkspaceDocuments(session: LspSession, signal: AbortSignal, allowAdditional:()=>boolean=()=>false): Promise<(() => boolean) | undefined> {
  const editors = [...sessionViews.get(session) ?? []].map(([view,entry])=>({view,entry,doc:view.state.doc}));
  const current = () => !signal.aborted && (allowAdditional()||(sessionViews.get(session)?.size ?? 0) === editors.length)
    && editors.every(({view,entry,doc})=>view.dom.isConnected && view.state.doc===doc && sessionViews.get(session)?.get(view)===entry);
  return current() && (await Promise.all(editors.map(({entry})=>entry.flush()))).every(Boolean) && current()
    ? current : undefined;
}

function semanticStates(session: LspSession) {
  return [...(sessionViews.get(session) ?? [])].flatMap(([view, entry]) =>
    entry.semanticDoc === view.state.doc ? [view.state] : []);
}

/**
 * Keeps the server's copy of one document: open with the editor, the whole
 * text again after each pause in typing (and before every request, so the
 * server answers about what's on screen), closed with the editor.
 */
class DocumentSync {
  private version = 1;
  private syncedDoc?: Text;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;
  private semanticEpoch = 0;
  private semanticSupported = false;
  private lensSupported = false;
  private lensResolve = false;
  private lensCommands: readonly string[] = [];
  private lensEpoch = 0;
  private lensCache?: { doc: Text; items: LspCodeLens[]; settled: Set<number> };
  private lensRunning?: number;
  private lensTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly executeLens = (command: NonNullable<LspCodeLens["command"]>) => {
    if (this.lensCommands.includes(command.command)) void this.session.request("workspace/executeCommand", { command: command.command, arguments: command.arguments }).catch(() => {});
  };
  private highlightSupported = false;
  private highlightTimer: ReturnType<typeof setTimeout> | undefined;
  private highlightEpoch = 0;
  private diagnosticSnapshot?: {doc:Text;items:readonly LspDiagnostic[]};
  private foldingSupported = false;
  private formatOnCloseBrace=false;
  private formatBraceRange=false;
  private formatTimer:ReturnType<typeof setTimeout>|undefined;
  private formatEpoch=0;
  private foldingEpoch = 0;
  private foldingTimer: ReturnType<typeof setTimeout> | undefined;
  /** Every notification in order — a change never overtakes the open. */
  private queue: Promise<void>;
  private readonly opened: Promise<boolean>;
  private readonly stopDiagnostics: () => void;
  private readonly stopRefresh: () => void;
  private readonly stopLensRefresh: () => void;
  private readonly stopView: () => void;
  private readonly sessionView: SessionView;
  private readonly hints: InlayHintController;

  constructor(
    private readonly session: LspSession,
    private readonly path: string,
    private readonly view: EditorView,
    private readonly onCapabilities: (value: unknown) => void,
  ) {
    this.version = session.nextDocumentVersion(path);
    session.invalidateDiagnostics(path,this.version);
    const registration = registerSessionView(session, view, path, () => this.invalidateSibling(), () => this.flushConfirmed());
    this.sessionView = registration.entry;
    this.hints = new InlayHintController(session, path, view, () => this.flushConfirmed());
    this.stopView = registration.dispose;
    this.stopRefresh = session.onSemanticRefresh(() => this.invalidateSibling());
    this.stopLensRefresh = session.onCodeLensRefresh(() => this.invalidateLenses());
    this.stopDiagnostics = session.onDiagnostics(path, (items, version, raw) => {
      if (this.stopped || this.timer !== undefined || (version !== undefined && version !== this.version)) return;
      this.diagnosticSnapshot={doc:view.state.doc,items:raw};
      syncDiagnostics(view, items);
    });
    const doc = view.state.doc;
    this.opened = session.didOpen(path, this.version, doc.toString()).then(() => { this.syncedDoc = doc; return true; }, () => false);
    this.queue = this.opened.then(() => {});
    void this.opened.then(async (opened) => {
      if (!opened || this.stopped) return;
      const capabilities = await session.start();
      this.onCapabilities(capabilities);
      const onType=(capabilities as {documentOnTypeFormattingProvider?:{firstTriggerCharacter?:unknown;moreTriggerCharacter?:unknown}}|undefined)?.documentOnTypeFormattingProvider;
      this.formatOnCloseBrace=onType?.firstTriggerCharacter==="}" || stringList(onType?.moreTriggerCharacter).includes("}");
      this.formatBraceRange=!!(capabilities as {documentRangeFormattingProvider?:unknown}|undefined)?.documentRangeFormattingProvider;
      this.hints.enable(capabilities);
      this.semanticSupported = !!semanticLegend(capabilities);
      const lensCaps = capabilities as { codeLensProvider?: { resolveProvider?: boolean }; executeCommandProvider?: { commands?: unknown } } | null;
      this.lensSupported = !!lensCaps?.codeLensProvider;
      this.lensResolve = lensCaps?.codeLensProvider?.resolveProvider === true;
      this.lensCommands = stringList(lensCaps?.executeCommandProvider?.commands);
      this.scheduleLenses(80);
      this.highlightSupported = !!(capabilities as { documentHighlightProvider?: unknown } | null)?.documentHighlightProvider;
      this.scheduleHighlights(120);
      this.foldingSupported = !!(capabilities as { foldingRangeProvider?: unknown } | null)?.foldingRangeProvider;
      this.scheduleFolding(80);
      this.invalidateSiblings();
      await this.refreshSymbols(doc);
    }).catch(() => {});
  }

  update(update: ViewUpdate) {
    if (update.docChanged || update.viewportChanged) this.hints.schedule(update.docChanged ? CHANGE_DEBOUNCE_MS + 80 : 160);
    if (update.selectionSet || update.docChanged) {
      this.scheduleHighlights(update.docChanged ? CHANGE_DEBOUNCE_MS : 120);
    }
    if (update.viewportChanged && !update.docChanged) this.scheduleLenses(160);
    if(update.docChanged||update.selectionSet){
      this.formatEpoch++;
      clearTimeout(this.formatTimer);
      if(update.docChanged)this.scheduleOnTypeFormat(update);
    }
    if (!update.docChanged) return;
    hierarchyChanged(this.session, update);
    this.diagnosticSnapshot=undefined;
    this.session.invalidateDiagnostics(this.path,this.version+1);
    const changedDoc=update.state.doc;
    queueMicrotask(()=>{if(!this.stopped&&this.view.state.doc===changedDoc&&!this.diagnosticSnapshot)syncDiagnostics(this.view,[]);});
    this.scheduleFolding(CHANGE_DEBOUNCE_MS + 80);
    this.invalidateLenses(CHANGE_DEBOUNCE_MS + 80);
    this.semanticEpoch++;
    this.sessionView.semanticDoc = undefined;
    clearTimeout(this.refreshTimer);
    this.refreshTimer = undefined;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), CHANGE_DEBOUNCE_MS);
  }

  private scheduleOnTypeFormat(update:ViewUpdate){
    const {state,view}=update,selection=state.selection;
    if((!this.formatOnCloseBrace&&!this.formatBraceRange)||state.readOnly||!state.facet(formatOnTypeEnabled)||view.composing)return;
    const pos=typedClosingBrace(update);
    if(pos===undefined)return;
    const doc=state.doc,epoch=this.formatEpoch,generation=formattingGeneration(view);
    const current=()=>!this.stopped&&epoch===this.formatEpoch&&formattingGeneration(view)===generation
      &&view.dom.isConnected&&view.state.doc===doc&&view.state.selection.eq(selection)&&!view.state.readOnly&&view.state.facet(formatOnTypeEnabled);
    this.formatTimer=setTimeout(()=>void (async()=>{
      try{
        if(!current())return;
        const scope=closingBraceScope(state,pos);
        if(!scope||!await this.flushConfirmed()||!current())return;
        const uri=uriFromPath(this.path),options={tabSize:state.tabSize,insertSpaces:!state.facet(indentUnit).includes("\t")};
        // A server can either explicitly support the close-brace trigger or
        // offer a real range formatter. Never substitute document formatting.
        const result=this.formatOnCloseBrace
          ? await this.session.request<unknown>("textDocument/onTypeFormatting",{textDocument:{uri},position:toPosition(doc,pos),ch:"}",options})
          : await this.session.request<unknown>("textDocument/rangeFormatting",{textDocument:{uri},range:{start:toPosition(doc,scope.from),end:toPosition(doc,scope.to)},options});
        if(!current()||!Array.isArray(result))return;
        const edits=renameWorkspaceEdit({changes:{[uri]:result}},new Map([[uri,{view,doc,version:this.session.documentVersion(this.path)}]]));
        if(!edits?.length)return;
        const changes=refinedSourceChanges(view.state,edits[0].changes);
        if(changes.empty||!confinedToBrace(changes,scope))return;
        const scroll=view.scrollSnapshot().map(changes);
        view.dispatch({changes,effects:scroll?[scroll]:[],userEvent:"input.format.onType"});
      }catch{/* Automatic formatting must not interrupt typing. */}
    })(),60);
  }

  diagnosticsFor(doc:Text,from:number,to:number){
    const snapshot=this.diagnosticSnapshot;
    return snapshot?.doc===doc?actionDiagnostics(doc,snapshot.items,from,to):[];
  }

  /** Sends a pending change now; false if the document never opened on the server. */
  async flush(): Promise<boolean> {
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
      const version = this.session.nextDocumentVersion(this.path);
      this.version = version;
      const doc = this.view.state.doc;
      this.queue = this.queue.then(async () => {
        if (await this.opened) {
          await this.session.didChange(this.path, version, doc.toString());
          this.syncedDoc = doc;
          this.invalidateSiblings();
        }
      }).catch(() => {});
      void this.queue.then(async () => {
        if (await this.opened) await this.refreshSymbols(doc);
      });
    }
    await this.queue;
    return this.opened;
  }

  /** Rename must not act on a revision whose didChange transport failed. */
  async flushConfirmed(): Promise<boolean> {
    return await this.flush() && !this.stopped && this.syncedDoc === this.view.state.doc;
  }

  /** A sibling was synced to this server: its declarations may influence
   * the current file. Requery standard LSP tokens, never infer them locally. */
  private invalidateSiblings() {
    for (const [view, entry] of sessionViews.get(this.session) ?? []) {
      if (view !== this.view) entry.invalidate();
    }
  }

  private invalidateSibling() {
    if (this.stopped) return;
    if (this.highlightSupported) {
      showDocumentHighlights(this.view, []);
      this.scheduleHighlights(120);
    }
    this.invalidateLenses();
    this.hints.invalidate(160);
    if (!this.semanticSupported) return;
    this.semanticEpoch++;
    if (this.sessionView.semanticDoc) {
      this.sessionView.semanticDoc = undefined;
      invalidateLanguageSymbols(this.view);
    }
    clearTimeout(this.refreshTimer);
    this.refreshTimer = undefined;
    // A pending local change will request fresh tokens after its own sync.
    if (this.timer !== undefined) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = undefined;
      void this.queue.then(() => {
        if (!this.stopped && this.timer === undefined) return this.refreshSymbols(this.view.state.doc);
      });
    }, 40);
  }

  private invalidateLenses(delay = 160) {
    if (this.stopped || !this.lensSupported) return;
    this.lensEpoch++;
    this.lensCache = undefined;
    this.lensRunning = undefined;
    // Local edits already mark rows pending in the state field (during the
    // transaction). Same-document refreshes must invalidate their commands too.
    invalidateCodeLenses(this.view);
    clearTimeout(this.lensTimer);
    this.lensTimer = undefined;
    this.scheduleLenses(delay);
  }

  private visibleUnresolvedLenses(cache: NonNullable<DocumentSync["lensCache"]>): number[] {
    if (!this.lensResolve) return [];
    const { doc, items, settled } = cache;
    const visible = this.view.visibleRanges;
    return items.flatMap((lens, index) => {
      if (lens?.command || settled.has(index) || !lens?.range?.start) return [];
      const line = lens.range.start.line + 1;
      if (!Number.isSafeInteger(line) || line < 1 || line > doc.lines) return [];
      const { from, to } = doc.line(line);
      return visible.some(range => from <= range.to && to >= range.from) ? [index] : [];
    });
  }

  private scheduleHighlights(delay: number) {
    const epoch = ++this.highlightEpoch;
    clearTimeout(this.highlightTimer);
    this.highlightTimer = undefined;
    if (this.stopped || !this.highlightSupported) return;
    const { doc, selection } = this.view.state;
    if (selection.ranges.length !== 1) return;
    if (doc.lineAt(selection.main.from).number !== doc.lineAt(selection.main.to).number) return;
    const offset = selection.main.from;
    const current = () => !this.stopped && this.highlightEpoch === epoch
      && this.view.state.doc === doc && this.view.state.selection.eq(selection);
    this.highlightTimer = setTimeout(async () => {
      this.highlightTimer = undefined;
      try {
        if (!await this.flush() || !current()) return;
        const result = await this.session.request<LspDocumentHighlight[] | null>(
          "textDocument/documentHighlight", at(this.view, this.path, offset),
        );
        if (current()) showDocumentHighlights(this.view, Array.isArray(result) ? result : []);
      } catch {
        if (current()) showDocumentHighlights(this.view, []);
      }
    }, delay);
  }

  private scheduleFolding(delay: number) {
    const epoch = ++this.foldingEpoch;
    clearTimeout(this.foldingTimer);
    this.foldingTimer = undefined;
    if (this.stopped || !this.foldingSupported) return;
    const doc = this.view.state.doc;
    const current = () => !this.stopped && epoch === this.foldingEpoch && this.view.state.doc === doc;
    this.foldingTimer = setTimeout(async () => {
      this.foldingTimer = undefined;
      try {
        if (!await this.flushConfirmed() || !current()) return;
        const result = await this.session.request<unknown>("textDocument/foldingRange", { textDocument: { uri: uriFromPath(this.path) } });
        if (current()) showFoldingRanges(this.view, result);
      } catch {
        if (current()) showFoldingRanges(this.view, []);
      }
    }, delay);
  }

  private scheduleLenses(delay: number) {
    if (this.stopped || !this.lensSupported || this.lensTimer !== undefined || this.lensRunning === this.lensEpoch) return;
    const doc = this.view.state.doc;
    if (this.lensCache?.doc === doc && !this.visibleUnresolvedLenses(this.lensCache).length) return;
    const epoch = this.lensEpoch;
    const current = () => !this.stopped && this.lensEpoch === epoch && this.view.state.doc === doc;
    this.lensTimer = setTimeout(async () => {
      this.lensTimer = undefined;
      if (!current()) return;
      this.lensRunning = epoch;
      let failed = false;
      const render = (cache: NonNullable<DocumentSync["lensCache"]>) => showCodeLenses(this.view, cache.items, this.lensCommands, this.session.clientCommands, uriFromPath(this.path), this.executeLens, cache.settled);
      try {
        if (!await this.flushConfirmed() || !current()) { failed = true; return; }
        let cache = this.lensCache;
        if (cache?.doc !== doc) {
          const result = await this.session.request<LspCodeLens[] | null>("textDocument/codeLens", { textDocument: { uri: uriFromPath(this.path) } });
          if (!current()) return;
          cache = { doc, items: Array.isArray(result) ? result : [], settled: new Set() };
          this.lensCache = cache;
          if (!this.lensResolve) for (const [index, item] of cache.items.entries()) {
            if (!item?.command) cache.settled.add(index);
          }
          render(cache);
        }
        // A scroll may change what is visible but cannot invalidate this
        // document generation or discard completed resolutions.
        const active = cache;
        const unresolved = this.visibleUnresolvedLenses(active).slice(0, 32);
        for (let i = 0; i < unresolved.length && current(); i += 4) {
          const batch = unresolved.slice(i, i + 4);
          const resolved = await Promise.all(batch.map(index => this.session.request<LspCodeLens>("codeLens/resolve", active.items[index]).catch(() => null)));
          if (!current()) return;
          for (let j = 0; j < batch.length; j++) {
            const index = batch[j], lens = resolved[j];
            // No repeated RPC for commandless or failed resolutions during
            // this generation; a server refresh or edit makes them eligible.
            active.settled.add(index);
            if (lens?.command) {
              active.items[index] = { ...active.items[index], command: lens.command };
            }
          }
          render(active);
        }
      } catch {
        failed = true; // Keep already rendered rows on transport failure.
      } finally {
        if (current()) {
          this.lensRunning = undefined;
          if (!failed) this.scheduleLenses(0);
        }
      }
    }, delay);
  }

  private async refreshSymbols(doc: Text) {
    if (this.stopped || this.view.state.doc !== doc) return;
    const epoch = ++this.semanticEpoch;
    const current = () => !this.stopped && this.view.state.doc === doc && this.semanticEpoch === epoch;
    try {
      const legend = semanticLegend(await this.session.start());
      if (!legend || !current() || !await this.flushConfirmed() || !current()) return;
      const result = await this.session.request<{ data: number[] } | null>("textDocument/semanticTokens/full", {
        textDocument: { uri: uriFromPath(this.path) },
      });
      if (current() && (result === null || Array.isArray(result?.data))) {
        showLanguageSymbols(this.view, doc.toString(), result === null ? [] : lspSemanticRanges(doc, legend, result.data));
        this.sessionView.semanticDoc = doc;
      }
    } catch {
      // Servers without semantic tokens keep their lexical highlighting.
    }
  }

  destroy() {
    this.stopped = true;
    this.formatEpoch++;
    clearTimeout(this.formatTimer);
    this.hints.destroy();
    this.highlightEpoch++;
    this.foldingEpoch++;
    clearTimeout(this.foldingTimer);
    this.lensEpoch++;
    clearTimeout(this.lensTimer);
    clearTimeout(this.highlightTimer);
    clearTimeout(this.refreshTimer);
    this.stopDiagnostics();
    this.stopRefresh();
    this.stopLensRefresh();
    this.stopView();
    // Do not allocate a newer version for discarded unsent text after a new view opens.
    clearTimeout(this.timer);
    this.timer=undefined;
    void this.queue.then(async()=>{
      if(await this.opened)await this.session.didClose(this.path,this.version).then(()=>this.invalidateSiblings()).catch(()=>{});
    });
  }
}

function stringList(value: unknown): readonly string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.length > 0) : [];
}

function serverCapabilities(value: unknown) {
  const caps = value as {
    completionProvider?: { triggerCharacters?: unknown; resolveProvider?: boolean };
    definitionProvider?: unknown;
    typeDefinitionProvider?: unknown;
    implementationProvider?: unknown;
    documentSymbolProvider?: unknown;
    documentFormattingProvider?: unknown;
    documentRangeFormattingProvider?: unknown;
    referencesProvider?: unknown;
    renameProvider?: boolean | { prepareProvider?: boolean };
    codeActionProvider?: boolean | { resolveProvider?: boolean };
    signatureHelpProvider?: { triggerCharacters?: unknown; retriggerCharacters?: unknown };
  } | undefined;
  return {
    initialized: caps!==undefined&&caps!==null,
    hierarchy: value,
    completion: !!caps?.completionProvider,
    documentSymbols: !!caps?.documentSymbolProvider,
    formatting: !!caps?.documentFormattingProvider,
    rangeFormatting: !!caps?.documentRangeFormattingProvider,
    triggers: stringList(caps?.completionProvider?.triggerCharacters),
    canResolve: caps?.completionProvider?.resolveProvider === true,
    signatures: !!caps?.signatureHelpProvider,
    definitions: !!caps?.definitionProvider,
    typeDefinitions: !!caps?.typeDefinitionProvider,
    implementations: !!caps?.implementationProvider,
    references: !!caps?.referencesProvider,
    rename: !!caps?.renameProvider,
    codeActions: !!caps?.codeActionProvider,
    resolveCodeActions: !!caps?.codeActionProvider && typeof caps.codeActionProvider === "object" && caps.codeActionProvider.resolveProvider === true,
    prepareRename: typeof caps?.renameProvider === "object" && caps.renameProvider.prepareProvider === true,
    signatureTriggers: [
      ...stringList(caps?.signatureHelpProvider?.triggerCharacters),
      ...stringList(caps?.signatureHelpProvider?.retriggerCharacters),
    ],
  };
}

/** What a request about `pos` names: the document and the position. */
function at(view: EditorView, path: string, pos: number) {
  return { textDocument: { uri: uriFromPath(path) }, position: toPosition(view.state.doc, pos) };
}

function sourceForDefinition(session: LspSession, targets: LspDefinition): DeclarationSource | undefined {
  for (const [view, entry] of sessionViews.get(session) ?? []) {
    const state = view.state;
    if (entry.semanticDoc !== state.doc) continue;
    const offset = localDefinitionOffset(targets, entry.uri, state.doc);
    if (offset !== undefined) return { state, offset };
  }
}

interface RenameSnapshot { editor:EditorView;entry:SessionView;doc:Text }

/** The same reviewed WorkspaceEdit conversion for a symbol rename or a
 * server's response to a file operation. The caller supplies only the RPC. */
async function requestWorkspaceRename(
  session:LspSession,view:EditorView,snapshots:readonly RenameSnapshot[],current:()=>boolean,
  query:()=>Promise<unknown>,workspaceText?:WorkspaceTextHost,
):Promise<readonly RenameDocumentEdit[]|null>{
  const buffers = new Map<string, RenameBuffer>();
  for (const { editor, entry, doc } of snapshots) {
    const path = pathFromUri(entry.uri);
    if (path === undefined || buffers.has(uriFromPath(path))) throw new Error(t("Rename contains unsupported or stale file changes."));
    buffers.set(uriFromPath(path), { view: editor, doc, version: session.documentVersion(path) });
  }
  const response = await query();
  if (!current()) throw new Error(t("Source changed; repeat the rename."));
  const targets=renameTargets(response);
  const missing=targets?.filter(target=>!buffers.has(target.uri))??[];
  if(!missing.length)return renameWorkspaceEdit(response,buffers);
  const workspace=workspaceText??session.host.workspaceText?.(session.root);
  const unsupported=()=>new Error(t("Rename contains unsupported or stale file changes."));
  if(!workspace)throw unsupported();
  const root=session.root.replace(/\\/g,"/").replace(/\/$/,"");
  const temporary: {path:string;text:string}[]=[];
  for(const target of missing){
    const file=pathFromUri(target.uri), normalized=file?.replace(/\\/g,"/");
    if(!file||!normalized?.startsWith(root+"/")||normalized.split("/").some(part=>part===".."||part===".")||getEditorView(file)||target.version!=null)throw unsupported();
    const text=await workspace.read(file);
    temporary.push({path:file,text});
    buffers.set(target.uri,diskRenameBuffer(view,file,text,workspace,1));
  }
  if(!current())throw new Error(t("Source changed; repeat the rename."));
  // Recompute the edit against the exact closed-file snapshots, not
  // guessed offsets from the first request. Any new target is rejected.
  const checked=await session.withTemporaryDocuments(temporary,async()=>{
    const result=await query();
    const legend=semanticLegend(await session.start());
    if(legend){
      for(let i=0;i<temporary.length;i+=8)await Promise.all(temporary.slice(i,i+8).map(async file=>{
        const key=uriFromPath(file.path),buffer=buffers.get(key);
        if(!buffer?.disk||!current())return;
        const tokens=await session.request<{data:number[]} | null>("textDocument/semanticTokens/full",{textDocument:{uri:key}}).catch(()=>null);
        if(tokens&&Array.isArray(tokens.data))buffers.set(key,{...buffer,disk:{...buffer.disk,semantic:lspSemanticRanges(buffer.doc,legend,tokens.data)}});
      }));
    }
    return result;
  },current);
  if(!current())throw new Error(t("Source changed; repeat the rename."));
  return renameWorkspaceEdit(checked,buffers);
}

export interface SessionFileRename {
  readonly edits: readonly RenameDocumentEdit[];
  readonly current:()=>boolean;
  readonly view?:EditorView;
  /** Call after the actual successful filesystem operation. */
  notifyRenamed():Promise<void>;
}

/** Prepare language-server file reference updates from the actual registered
 * capability. Does not move the file or mutate any editor. */
export async function prepareSessionFileRename(root:string,move:FileMove):Promise<SessionFileRename>{
  const sessions=activeLspSessions(root);
  const notifications:LspSession[]=[];
  const checks:(()=>boolean)[]=[];
  const edits:RenameDocumentEdit[]=[];
  let view:EditorView|undefined;
  let workspaceText:WorkspaceTextHost|undefined;
  let host: LspSession["host"]|undefined;
  for(const session of sessions){
    const capabilities=await session.start().catch(()=>null);
    if(!capabilities)continue;
    if(fileOperationMatches(capabilities,"didRename",root,move))notifications.push(session);
    if(!fileOperationMatches(capabilities,"willRename",root,move))continue;
    const snapshots=[...sessionViews.get(session)??[]].map(([editor,entry])=>({editor,entry,doc:editor.state.doc}));
    if(!snapshots.length)continue;
    const originalCurrent=()=>snapshots.every(({editor,entry,doc})=>editor.state.doc===doc&&editor.dom.isConnected&&sessionViews.get(session)?.get(editor)===entry);
    const current=()=>originalCurrent()&&sessionViews.get(session)?.size===snapshots.length;
    if(!current()||!(await Promise.all(snapshots.map(({entry})=>entry.flush()))).every(Boolean)||!current())throw new Error(t("Source changed; repeat the rename."));
    if(host&&host!==session.host)throw new Error(t("Rename contains unsupported or stale file changes."));
    host=session.host;
    workspaceText??=host.workspaceText?.(root);
    const anchor=snapshots[0].editor;
    const proposed=await requestWorkspaceRename(session,anchor,snapshots,current,()=>session.request("workspace/willRenameFiles",fileRenameParams(move)),workspaceText);
    checks.push(originalCurrent);
    if(!proposed?.length)continue;
    view??=anchor;
    for(const edit of proposed){
      // Conflicting providers must not partially apply a file rename.
      if(edits.some(existing=>existing.uri===edit.uri))throw new Error(t("Rename contains unsupported or stale file changes."));
      edits.push(edit);
    }
  }
  return {edits,view,current:()=>checks.every(check=>check()),async notifyRenamed(){
    const results=await Promise.allSettled(notifications.map(session=>session.host.notify(session.root,session.language,"workspace/didRenameFiles",fileRenameParams(move))));
    const errors=results.flatMap(result=>result.status==="rejected"?[result.reason]:[]);
    if(errors.length)throw new AggregateError(errors,"workspace/didRenameFiles");
  }};
}

/**
 * Language server features for the editor of `path`: the document kept in
 * sync, completion, hover, and Go To Definition (F12, Ctrl/Cmd+click) through
 * the file open bus. Diagnostics reach the editor through the Error List's
 * store, like a build's.
 */
export function lspExtension(
  session: LspSession, path: string, { shiftClick = false }: { shiftClick?: boolean } = {},
): Extension {
  let capabilities = serverCapabilities(undefined);
  const sync = ViewPlugin.define((view) => new DocumentSync(session, path, view, (value) => {
    capabilities = serverCapabilities(value);
    notifyEditorUpdate();
  }));
  const ready = (view: EditorView) => view.plugin(sync)?.flush() ?? Promise.resolve(false);

  type Navigation = "definition" | "typeDefinition" | "implementation";
  const capability = (kind: Navigation) => kind === "definition" ? capabilities.definitions
    : kind === "typeDefinition" ? capabilities.typeDefinitions : capabilities.implementations;
  const navigator = (kind: Navigation) => {
    if (!capability(kind) && (kind !== "definition" || capabilities.initialized)) return undefined;
    return async ({ view, offset }: import("./languageIntelligence").LanguageRequest): Promise<import("./languageIntelligence").LanguageDefinition | undefined> => {
      const doc = view.state.doc;
      if (!await ready(view) || !capability(kind) || view.state.doc !== doc) return undefined;
      const result = await session.request<LspDefinition>("textDocument/" + kind, at(view, path, offset));
      if (view.state.doc !== doc) return undefined;
      const locations = definitionLocations(result);
      if (locations.length <= 1) {
        const open = toOpenRequest(locations);
        return open ? { open } : undefined;
      }
      const root = session.root.replace(/\\/g, "/").replace(/\/$/, "");
      const buffers = new Map([...sessionViews.get(session) ?? []].map(([editor, entry]) => [pathFromUri(entry.uri), editor.state.doc.toString()]));
      const hits = await referenceHits(locations, async file => {
        const buffer = buffers.get(file);
        if (buffer !== undefined) return buffer;
        const normalized = file.replace(/\\/g, "/");
        if (!normalized.startsWith(root + "/") || normalized.split("/").includes("..")) return undefined;
        return hostFiles.read(file);
      });
      const caption = kind === "implementation" ? t("Go To Implementation") : kind === "typeDefinition" ? t("Go To Type Definition") : t("Go To Definition");
      return view.state.doc === doc ? { locations: { root: session.root, hits }, caption } : undefined;
    };
  };

  // CodeMirror's basicSetup includes literal selection matching. An LSP
  // document uses actual symbol occurrences instead, even for a selection.
  return [highlightSelectionMatches({ maxMatches: 0 }), sync, documentHighlights, codeLensRows, inlayHints, lspFolding, Prec.high(languageIntelligence({
    get triggers() { return capabilities.triggers; },
    get complete() {
      if(capabilities.initialized&&!capabilities.completion)return undefined;
      return async ({ view, offset, wordStart, explicit, trigger, signal }: import("./languageIntelligence").CompletionRequest) => {
      const doc = view.state.doc, connection=view.plugin(sync);
      if (!connection||!await connection.flushConfirmed()||!capabilities.completion) return null;
      if (signal.aborted || view.state.doc !== doc) return null;
      // Member and import candidates may depend on another unsaved document.
      // Flush only its pending changes, then fence the response by the same
      // workspace revision so the popup never lists stale declarations.
      const current=await confirmedWorkspaceDocuments(session,signal);
      if(!current||!current()||view.state.doc!==doc)return null;
      const context = !explicit && trigger ? { triggerKind: 2, triggerCharacter: trigger } : { triggerKind: 1 };
      const result = await session.request<LspCompletionResult>("textDocument/completion", { ...at(view, path, offset), context });
      if(!current()||view.state.doc!==doc)return null;
      const resolve = capabilities.canResolve ? (item: LspCompletionItem) =>
        !current() || view.state.doc !== doc
          ? Promise.resolve(null)
          : session.request<LspCompletionItem | null>("completionItem/resolve", item) : undefined;
      const converted = toCompletions(doc, result, wordStart, offset, resolve, () => view.state,
        () => semanticStates(session));
      return converted.options.length ? converted : null;
      };
    },
    get signatureTriggers() { return capabilities.signatureTriggers; },
    get signatures() {
      if(!capabilities.signatures)return undefined;
      return async ({ view, offset, trigger, explicit, retrigger, signal }: import("./signatureHelp").SignatureRequest) => {
      const doc = view.state.doc;
      if (!await ready(view) || !capabilities.signatures || signal.aborted || view.state.doc !== doc) return null;
      const context = {
        triggerKind: explicit ? 1 : trigger ? 2 : 3,
        triggerCharacter: trigger,
        isRetrigger: retrigger,
      };
      const result = await session.request<LspSignatureHelp | null>("textDocument/signatureHelp", {
        ...at(view, path, offset), context,
      });
      return fromLspSignatureHelp(result);
      };
    },
    async hover({ view, offset }) {
      const doc = view.state.doc;
      if (!await ready(view) || view.state.doc !== doc) return null;
      const params = at(view, path, offset);
      const result = await session.request<LspHover | null>("textDocument/hover", params);
      if (!result || !markupText(result.contents).trim() || view.state.doc !== doc) return null;
      let source: DeclarationSource | undefined;
      if (capabilities.definitions && resolvedSymbolAt(view.state, offset)) {
        const targets = await session.request<LspDefinition>("textDocument/definition", params).catch(() => null);
        source = sourceForDefinition(session, targets);
        if (view.state.doc !== doc) return null;
      }
      return {
        from: result.range ? toOffset(doc, result.range.start) : offset,
        to: result.range ? toOffset(doc, result.range.end) : offset,
        contents: result.contents,
        source,
      };
    },
    async documentSymbols(view, signal) {
      const doc = view.state.doc, connection = view.plugin(sync);
      const current = () => !signal.aborted && view.state.doc === doc && view.plugin(sync) === connection;
      if (!connection || !await connection.flushConfirmed() || !current()) return undefined;
      if (!serverCapabilities(await session.start()).documentSymbols || !current()) return undefined;
      const uri = uriFromPath(path);
      const result = await session.request<unknown>("textDocument/documentSymbol", { textDocument: { uri } });
      return current() ? documentSymbols(doc, uri, result) : undefined;
    },
    get references() {
      if (!capabilities.references) return undefined;
      return async ({ view, offset, signal, includeDeclaration }: import("./languageIntelligence").ReferenceRequest) => {
        const doc = view.state.doc;
        if (!await ready(view) || view.state.doc !== doc) return undefined;
        const workspaceCurrent=await confirmedWorkspaceDocuments(session,signal);
        if(!workspaceCurrent || view.state.doc!==doc)return undefined;
        const buffers = new Map([...sessionViews.get(session) ?? []].map(([editor, entry]) => [
          pathFromUri(entry.uri), { editor, doc: editor.state.doc },
        ]));
        const current = () => workspaceCurrent() && view.state.doc === doc && [...buffers.values()].every(item => item.editor.state.doc === item.doc);
        const result = await session.request<LspLocation[] | null>("textDocument/references", {
          ...at(view, path, offset), context: { includeDeclaration },
        });
        if (!current()) return undefined;
        const root = session.root.replace(/\\/g, "/").replace(/\/$/, "");
        const hits = await referenceHits(Array.isArray(result) ? result : [], async file => {
          const buffer = buffers.get(file);
          if (buffer) return buffer.doc.toString();
          const normalized = file.replace(/\\/g, "/");
          // Preview only files in this language server's workspace. Results
          // elsewhere still retain their location for explicit navigation.
          if (!normalized.startsWith(root + "/") || normalized.split("/").includes("..")) return undefined;
          return hostFiles.read(file);
        }, signal);
        return current() ? { root: session.root, hits } : undefined;
      };
    },
    get codeActions() {
      if (!capabilities.codeActions) return undefined;
      return async ({view, from, to}: import("./languageIntelligence").CodeActionRequest) => {
        const doc=view.state.doc, connection=view.plugin(sync);
        const snapshots=[...sessionViews.get(session)??[]].map(([editor,entry])=>({editor,entry,doc:editor.state.doc}));
        const current=()=>view.plugin(sync)===connection&&!view.state.readOnly&&sessionViews.get(session)?.size===snapshots.length&&snapshots.every(({editor,entry,doc})=>editor.state.doc===doc&&editor.dom.isConnected&&sessionViews.get(session)?.get(editor)===entry);
        const confirmed=async()=>current()&&(await Promise.all(snapshots.map(({entry})=>entry.flush()))).every(Boolean)&&current();
        if(!connection||!snapshots.some(item=>item.editor===view)||!await confirmed())return [];
        const params={textDocument:{uri:uriFromPath(path)},range:{start:toPosition(doc,from),end:toPosition(doc,to)},context:{diagnostics:connection.diagnosticsFor(doc,from,to),triggerKind:1}};
        const discover=async()=>codeActionCandidates(await session.request("textDocument/codeAction",params),capabilities.resolveCodeActions);
        const actions=await discover();
        if(!current())return [];
        return actions.map(action=>({title:action.title,kind:action.kind,preferred:action.isPreferred===true,async apply(){
          if(!await confirmed())throw new Error(t("Source changed; repeat the code action."));
          const query=async()=>{
            const fresh=(await discover()).find(candidate=>actionIdentity(candidate)===actionIdentity(action));
            if(!fresh||!current())throw new Error(t("Source changed; repeat the code action."));
            return resolvedActionEdit(fresh,item=>session.request("codeAction/resolve",item));
          };
          const first=splitResourceEdit(await query(),session.root);
          if(!current())throw new Error(t("Source changed; repeat the code action."));
          const workspace=session.host.workspaceText?.(session.root), creation=first.create;
          if(creation&&(!workspace?.create||getEditorView(creation.path)))throw new Error(t("Rename contains unsupported or stale file changes."));
          let initial=true;
          const checkedQuery=async()=>{
            if(initial){initial=false;return first.text;}
            const fresh=splitResourceEdit(await query(),session.root);
            if(JSON.stringify(fresh.create)!==JSON.stringify(creation))throw new Error(t("Source changed; repeat the code action."));
            return fresh.text;
          };
          const edits=await requestWorkspaceRename(session,view,snapshots,current,checkedQuery,workspace);
          if(!edits?.length&&!creation)throw new Error(t("The language server did not return code action edits."));
          const reviewedEdits=edits??[];
          // Structural contracts and multi-file edits deserve the same
          // explicit review as creation; simple local assists remain immediate.
          const structural=action.kind==="refactor.extract.interface"||action.kind==="refactor.rewrite.pullMemberUp";
          if(!creation&&!structural&&reviewedEdits.length<=1){await applyRenamePlan(reviewedEdits,current);return;}
          const valid=()=>current()&&(!creation||!getEditorView(creation.path));
          const created:RenameDocumentEdit|undefined=creation?{...diskRenameBuffer(view,creation.path,"",workspace!,1),uri:creation.uri,created:true,changes:[{from:0,to:0,insert:creation.contents}]}:undefined;
          const preview=await previewSemantic(session,created?[...reviewedEdits,created]:reviewedEdits,valid);
          if(!valid())throw new Error(t("Source changed; repeat the code action."));
          if(!openDockRename({view,placeholder:"",fixedName:creation?.path??path,caption:action.title,current:valid,onFinish:()=>{},
            async request(){if(!valid())throw new Error(t("Source changed; repeat the code action."));return preview;},
            async apply(reviewed){
              if(reviewed!==preview||!valid()||!await confirmed())throw new Error(t("Source changed; repeat the code action."));
              await applyRenamePlan(reviewed.filter(edit=>!edit.created),valid,creation?async()=>{
                if(getEditorView(creation.path))throw new Error(t("Source changed; repeat the code action."));
                await workspace!.create!(creation.path,creation.contents);
              }:undefined);
            },
          }))throw new Error(t("Rename contains unsupported or stale file changes."));
          await previewDockRename();
        }}));
      };
    },
    supportsHierarchy(direction: HierarchyDirection) {
      return hierarchySupported(capabilities.hierarchy, direction);
    },
    hierarchy({ view, offset }: import("./languageIntelligence").LanguageRequest, direction: HierarchyDirection) {
      if (!hierarchySupported(capabilities.hierarchy, direction)) return undefined;
      const connection = view.plugin(sync);
      if (!connection) return undefined;
      let anchor = hierarchyAnchor(view.state, offset);
      const snapshot = () => [...sessionViews.get(session) ?? []].map(([editor, entry]) => ({ editor, entry, doc: editor.state.doc }));
      const intact = (items: ReturnType<typeof snapshot>) => items.every(({ editor, entry, doc }) =>
        editor.state.doc === doc && editor.dom.isConnected && sessionViews.get(session)?.get(editor) === entry);
      const connected = () => view.plugin(sync) === connection && view.dom.isConnected && sessionViews.get(session)?.has(view)
        && hierarchySupported(capabilities.hierarchy, direction) && session.documentVersion(path) !== undefined;
      const request = (method: string, params: unknown) => session.request<unknown>(method, params);
      const generation = (position: number): import("./hierarchyDockStore").DockHierarchyRequest => {
        const epoch = hierarchyEpoch(session), originals = snapshot();
        const current = () => !!connected() && hierarchyEpoch(session) === epoch && intact(originals)
          && sessionViews.get(session)?.size === originals.length;
        const confirmed = async (valid: () => boolean) => {
          const items = snapshot();
          const same = () => valid() && intact(items) && sessionViews.get(session)?.size === items.length;
          return same() && (await Promise.all(items.map(({ entry }) => entry.flush()))).every(Boolean) && same();
        };
        const params = at(view, path, position);
        return {
          direction, current,
          async prepare(live) {
            const valid = () => live() && current();
            if (!await confirmed(valid)) return undefined;
            return prepareHierarchy(request, direction, params, valid);
          },
          async expand(node: HierarchyNode, live, relationDirection) {
            const valid = () => live() && current();
            if (!await confirmed(valid)) return undefined;
            return expandHierarchy(request, relationDirection, node, valid);
          },
          subscribeRefresh(notify) {
            return onHierarchyChange(session, update => {
              if (update?.view === view && anchor) anchor = mapHierarchyAnchor(anchor, update.changes, update.state);
              notify();
            });
          },
          refresh() { return anchor && connected() ? generation(anchor.offset) : undefined; },
        };
      };
      return generation(offset);
    },
    get prepareRename() {
      if (!capabilities.rename) return undefined;
      return async ({ view, offset }: import("./languageIntelligence").LanguageRequest) => {
        const entries = [...sessionViews.get(session) ?? []];
        const snapshots = entries.map(([editor, entry]) => ({ editor, entry, doc: editor.state.doc }));
        const originalCurrent = () => snapshots.every(({ editor, entry, doc }) => editor.state.doc === doc && editor.dom.isConnected && sessionViews.get(session)?.get(editor) === entry);
        const current = () => originalCurrent() && sessionViews.get(session)?.size === snapshots.length;
        if (!current() || !snapshots.some(item => item.editor === view) || !(await Promise.all(snapshots.map(({ entry }) => entry.flush()))).every(Boolean) || !current()) return null;
        const word = view.state.wordAt(offset), fallback = word ? view.state.doc.sliceString(word.from, word.to) : undefined;
        const params = at(view, path, offset);
        const placeholder = capabilities.prepareRename
          ? renamePlaceholder(view.state.doc, await session.request("textDocument/prepareRename", params), fallback)
          : fallback;
        if (!placeholder || !current()) return null;
        return { placeholder, current:originalCurrent, async rename(newName: string) {
          if (!current() || !(await Promise.all(snapshots.map(({ entry }) => entry.flush()))).every(Boolean) || !current()) {
            throw new Error(t("Source changed; repeat the rename."));
          }
          return requestWorkspaceRename(session,view,snapshots,current,()=>session.request("textDocument/rename",{...params,newName}));
        } };
      };
    },
    get formatSelection(){return capabilities.rangeFormatting;},
    get formatDocument(){return capabilities.formatting;},
    get format(){
      if(!capabilities.formatting&&!capabilities.rangeFormatting)return undefined;
      return async ({view,range}:import("./languageIntelligence").LanguageRequest & {range?:{from:number;to:number}})=>{
        if(range?!capabilities.rangeFormatting:!capabilities.formatting)return undefined;
        const doc=view.state.doc,connection=view.plugin(sync);
        const current=()=>view.state.doc===doc&&view.plugin(sync)===connection;
        if(!connection||!await connection.flushConfirmed()||!current())return undefined;
        const uri=uriFromPath(path),options={tabSize:view.state.tabSize,insertSpaces:!view.state.facet(indentUnit).includes("\t")};
        const params={textDocument:{uri},options,...range&&{range:{start:toPosition(doc,range.from),end:toPosition(doc,range.to)}}};
        const result=await session.request<unknown>(range?"textDocument/rangeFormatting":"textDocument/formatting",params);
        if(!current()||!Array.isArray(result))return undefined;
        const edits=renameWorkspaceEdit({changes:{[uri]:result}},new Map([[uri,{view,doc,version:session.documentVersion(path)}]]));
        return edits ? edits[0]?.changes??[] : undefined;
      };
    },
    get definition() { return navigator("definition"); },
    get typeDefinition() { return navigator("typeDefinition"); },
    get implementation() { return navigator("implementation"); },
  }, { shiftClick }))];
}
