import type { UnlistenFn } from "@tauri-apps/api/event";
import { useCallback,useMemo,useSyncExternalStore } from "react";
import { clearDiagnostics, setDiagnostics, type Diagnostic } from "../infra/diagnostics";
import { errorText,isBackendMessage,t } from "../infra/i18n";
import { events,messages } from "../infra/host/host.generated";
import { appendOutputLine,MAX_LINES_DEFAULT } from "../widgets/OutputPanel/outputBuffer";
import { reportError } from "../output/reportError";
import { toDiagnostics, type LspDiagnostic } from "./convert";
import type { ClientAction, LspHost } from "./lspHost";
import { pathFromUri, uriFromPath } from "./uri";
import { parallelMap } from "./parallel";

/** The Error List's set for a server's diagnostics of one file. */
function diagnosticsKey(host: LspHost, root: string, language: string, path: string): string {
  return `lsp:${sessionKey(host, root, language)}\u0000${path}`;
}

function canonicalPath(path: string): string {
  return pathFromUri(uriFromPath(path)) ?? path;
}

/**
 * One language server for one workspace root, as the editors of its files
 * share it: started on first use, its diagnostics kept in the Error List
 * (`live`), its failure to start reported once.
 */
export class LspSession {
  private started?: Promise<unknown>;
  private closing?: Promise<void>;
  private stableTimer?: ReturnType<typeof setTimeout>;
  private readonly semanticRefresh = new Set<() => void>();
  private readonly codeLensRefresh = new Set<() => void>();
  private readonly inlayHintRefresh = new Set<() => void>();
  clientCommands: Readonly<Record<string, ClientAction>> = {};
  private readonly documentVersions = new Map<string, number>();
  private readonly versionClock = new Map<string, number>();
  private readonly diagnosticMinimum = new Map<string, number>();
  private readonly documentJobs = new Map<string, Promise<void>>();
  private readonly progressTitles = new Map<string | number, string>();
  private temporaryDocuments?: Promise<void>;

  constructor(
    readonly host: LspHost,
    readonly root: string,
    readonly language: string
  ) {}

  /** Starts the server once: its capabilities. A failed start is reported and retried on the next use. */
  start(): Promise<unknown> {
    if (this.closing) return Promise.reject(new Error("Language server session closed"));
    if (!this.started) {
      const key = sessionKey(this.host, this.root, this.language);
      this.started = Promise.resolve(closingSessions.get(key)).catch(() => {}).then(async () => {
        await watchNotifications(this.host).catch(() => {});
        if (this.closing) return;
        const languages = await this.host.languages().catch(() => []);
        this.clientCommands = languages.find(language => language.id === this.language)?.clientCommands ?? {};
        if (this.closing) return;
        return this.host.start(this.root, this.language);
      }).then(capabilities=>{
        if(this.closing)return capabilities;
        const attempts=failures.get(key)??0;
        if(attempts)lspLog(this.language,t("Language server reconnected."));
        // A server that exits just after initialize is still a crash loop.
        clearTimeout(this.stableTimer);
        this.stableTimer=setTimeout(()=>failures.delete(key),10_000);
        return capabilities;
      }).catch((err) => {
        this.started = undefined;
        if(!this.closing){
          if(!scheduleRecovery(this,errorText(err)))reportError(errorText(err));
        }
        throw err;
      });
    }
    return this.started;
  }

  async request<T>(method: string, params: unknown): Promise<T> {
    await this.start();
    if (this.closing) throw new Error("Language server session closed");
    return this.observe(this.host.request<T>(this.root, this.language, method, params));
  }

  private async observe<T>(operation:Promise<T>):Promise<T>{
    try{return await operation;}
    catch(error){
      if(!this.closing&&isBackendMessage(error)&&
        (error.text===messages.lsp.stopped||error.text===messages.lsp.failed))
        this.serverStopped(errorText(error));
      throw error;
    }
  }

  /** A host process died unexpectedly. Retire this session, then reopen its
   * live editor documents through the shared lifecycle hook. */
  serverStopped(reason:string):void{
    if(this.closing)return;
    if(!scheduleRecovery(this,reason)){
      // No live editor needs an immediate restart, but don't leave a dead
      // cached session for the next document that is opened.
      void this.stop().catch(()=>{});
    }
  }

  /** Serialize a path across editor lifetimes as well as within a single view. */
  private documentOperation(path:string, action:()=>Promise<void>):Promise<void> {
    const key=canonicalPath(path), previous=this.documentJobs.get(key)??Promise.resolve();
    // Capture the active overlay reservation at admission, not when this
    // path's previous operation eventually completes. Otherwise an overlay
    // awaiting the older path operation can deadlock with that operation.
    const overlay=this.temporaryDocuments;
    const next=previous.catch(()=>{}).then(()=>overlay).then(action);
    this.documentJobs.set(key,next);
    void next.finally(()=>{if(this.documentJobs.get(key)===next)this.documentJobs.delete(key);}).catch(()=>{});
    return next;
  }

  async didOpen(path: string, version: number, text: string): Promise<void> {
    return this.documentOperation(path,async()=>{
      await this.start();
      if (this.closing) throw new Error("Language server session closed");
      const key = canonicalPath(path), previous=this.documentVersions.get(key);
      if (previous!==undefined && previous>=version) return;
      // A replacement editor may mount before the old editor's queued close.
      // Close the old protocol document first; the old close then sees the new version and is ignored.
      if(previous!==undefined) await this.observe(this.host.didClose(this.root,this.language,path));
      this.versionClock.set(key, Math.max(version,this.versionClock.get(key)??0));
      this.documentVersions.set(key, version);
      await this.observe(this.host.didOpen(this.root, this.language, path, version, text));
    });
  }

  async didChange(path: string, version: number, text: string): Promise<void> {
    return this.documentOperation(path,async()=>{
      if (this.closing) return;
      const key = canonicalPath(path), current=this.documentVersions.get(key);
      if(current===undefined || current>=version) return;
      this.versionClock.set(key, Math.max(version,this.versionClock.get(key)??0));
      this.documentVersions.set(key, version);
      await this.observe(this.host.didChange(this.root, this.language, path, version, text));
    });
  }

  async didSave(path: string): Promise<void> {
    return this.documentOperation(path,async()=>{
      if(this.closing || !this.documentVersions.has(canonicalPath(path)))return;
      await this.observe(this.host.didSave(this.root, this.language, path));
    });
  }

  async didClose(path: string, expectedVersion?: number): Promise<void> {
    return this.documentOperation(path,async()=>{
      const key=canonicalPath(path), current=this.documentVersions.get(key);
      if(current===undefined || expectedVersion!==undefined && current!==expectedVersion)return;
      this.documentVersions.delete(key);
      this.diagnosticMinimum.delete(key);
      setDiagnostics(diagnosticsKey(this.host,this.root,this.language,key),[]);
      if(!this.closing)await this.observe(this.host.didClose(this.root, this.language, path));
    });
  }

  /** For closed-file refactors, give the server the exact disk snapshots
   * used in the preview. Ordinary editor open/change/close operations wait
   * until the temporary overlays have been closed. */
  async withTemporaryDocuments<T>(files:readonly {path:string;text:string}[], operation:()=>Promise<T>, current:()=>boolean):Promise<T>{
    // Reserve the entire session before the first await. Operations already
    // admitted (especially a deferred didClose) must finish before didOpen
    // of an overlay; newly admitted operations wait for our reservation.
    const previous=this.temporaryDocuments;
    const earlier=[...this.documentJobs.values()];
    let release!:()=>void;
    const reservation=new Promise<void>(resolve=>{release=resolve;});
    this.temporaryDocuments=reservation;
    const opened:string[]=[];
    let completed=false;
    const stale=()=>new Error(t("Source changed; repeat the rename."));
    try{
      await previous;
      const earlierResults=await Promise.allSettled(earlier);
      const failedJob=earlierResults.find(result=>result.status==="rejected");
      if(failedJob?.status==="rejected")throw failedJob.reason;
      await this.start();
      if(this.closing||!current())throw stale();
      const seen=new Set<string>();
      for(const file of files){
        const key=canonicalPath(file.path);
        if(seen.has(key)||this.documentVersions.has(key))throw stale();
        seen.add(key);
      }
      await parallelMap(files,4,async file=>{
        if(this.closing||!current())throw stale();
        await this.observe(this.host.didOpen(this.root,this.language,file.path,1,file.text));
        opened.push(file.path);
      });
      if(this.closing||!current())throw stale();
      const result=await operation();
      if(this.closing||!current())throw stale();
      completed=true;
      return result;
    }finally{
      try{
        // Do not close a document while its open (or the caller's queries)
        // are in flight. Preserve the original operation error on failure.
        // A stopped session has lost ownership of every protocol document.
        // Never send its late closes into a replacement server generation.
        const results=this.closing?[]:await Promise.allSettled(opened.reverse().map(path=>this.host.didClose(this.root,this.language,path)));
        const failed=results.find(result=>result.status==="rejected");
        if(completed&&failed?.status==="rejected")throw failed.reason;
      }finally{if(this.temporaryDocuments===reservation)this.temporaryDocuments=undefined;release();}
    }
  }

  /** Report protocol messages and bounded work-done progress in the normal
   * Output panel. Intermediate progress updates are deliberately not logged. */
  logNotification(method: string, params: unknown): void {
    if (this.closing || !params || typeof params !== "object") return;
    if (method === "window/logMessage" || method === "window/showMessage") {
      const message = (params as { message?: unknown }).message;
      if (typeof message === "string" && message.trim()) lspLog(this.language, message);
      return;
    }
    const { token, value } = params as { token?: unknown; value?: { kind?: unknown; title?: unknown; message?: unknown } };
    if ((typeof token !== "string" && typeof token !== "number") || !value) return;
    const message = typeof value.message === "string" ? value.message : "";
    if (value.kind === "begin" && typeof value.title === "string" && value.title.trim()) {
      if (this.progressTitles.has(token) || this.progressTitles.size >= 128) return;
      this.progressTitles.set(token, value.title);
      lspLog(this.language, message ? `${value.title}: ${message}` : value.title);
    } else if (value.kind === "end") {
      const title = this.progressTitles.get(token);
      if (title === undefined) return;
      this.progressTitles.delete(token);
      lspLog(this.language, message ? `${title}: ${message}` : t("{title}: finished.", { title }));
    }
  }

  /** Last revision sent to this server for an open document. */
  documentVersion(path: string): number | undefined {
    return this.documentVersions.get(canonicalPath(path));
  }

  /** Versions remain monotonic even when the same file is closed and reopened. */
  nextDocumentVersion(path:string):number {
    const key=canonicalPath(path), next=(this.versionClock.get(key)??0)+1;
    this.versionClock.set(key,next);
    return next;
  }

  /** A local edit makes the previously sent text stale before debounce expires. */
  invalidateDiagnostics(path:string, nextVersion:number) {
    const key=canonicalPath(path);
    this.diagnosticMinimum.set(key,Math.max(nextVersion,this.diagnosticMinimum.get(key)??0));
    setDiagnostics(diagnosticsKey(this.host,this.root,this.language,key),[]);
  }

  /** Reject stale versioned diagnostics and all notifications for dirty unsent text. */
  acceptsDiagnostics(path: string, version?: number): boolean {
    const key=canonicalPath(path);
    const current=this.documentVersions.get(key), last=this.versionClock.get(key), minimum=this.diagnosticMinimum.get(key);
    if(this.closing || minimum!==undefined && (current??0)<minimum) return false;
    if(current===undefined) return version===undefined || last===undefined || version>last;
    return version===undefined || version===current;
  }

  /** Subscribe a document view to the same diagnostics that reach the Error List. */
  onDiagnostics(path: string, receive: (items: readonly Diagnostic[], version: number | undefined, raw: readonly LspDiagnostic[]) => void): () => void {
    const key = diagnosticsKey(this.host, this.root, this.language, canonicalPath(path));
    let hostListeners = diagnosticListeners.get(this.host);
    if (!hostListeners) {
      hostListeners = new Map();
      diagnosticListeners.set(this.host, hostListeners);
    }
    const listeners = hostListeners.get(key) ?? new Set();
    hostListeners.set(key, listeners);
    listeners.add(receive);
    return () => {
      listeners.delete(receive);
      if (listeners.size === 0) hostListeners.delete(key);
    };
  }

  /** Every open view may subscribe to standard server-initiated refresh. */
  onSemanticRefresh(receive: () => void): () => void {
    this.semanticRefresh.add(receive);
    return () => { this.semanticRefresh.delete(receive); };
  }

  /** Dispatch only to views of this session; the host has acknowledged it. */
  refreshSemanticTokens(): void {
    if (!this.closing) this.semanticRefresh.forEach((receive) => receive());
  }

  /** Subscribe to standard workspace/codeLens/refresh requests. */
  onCodeLensRefresh(receive: () => void): () => void {
    this.codeLensRefresh.add(receive);
    return () => { this.codeLensRefresh.delete(receive); };
  }

  /** Refresh the lenses of only this server session. */
  refreshCodeLenses(): void {
    if (!this.closing) this.codeLensRefresh.forEach(receive => receive());
  }

  /** Subscribe to standard workspace/inlayHint/refresh requests. */
  onInlayHintRefresh(receive: () => void): () => void {
    this.inlayHintRefresh.add(receive);
    return () => { this.inlayHintRefresh.delete(receive); };
  }

  /** Refresh inlay hints of only this server session. */
  refreshInlayHints(): void {
    if (!this.closing) this.inlayHintRefresh.forEach(receive => receive());
  }

  /** Stops the server and drops its diagnostics. */
  stop(): Promise<void> {
    if (this.closing) return this.closing;
    const key = sessionKey(this.host, this.root, this.language);
    if(sessions.get(key)===this)sessions.delete(key);
    clearTimeout(this.stableTimer);
    this.semanticRefresh.clear();
    this.codeLensRefresh.clear();
    this.inlayHintRefresh.clear();
    this.documentVersions.clear();
    this.versionClock.clear();
    this.diagnosticMinimum.clear();
    this.progressTitles.clear();
    const started = this.started;
    const previous = closingSessions.get(key);
    clearDiagnostics((key) => key.startsWith(diagnosticsKey(this.host, this.root, this.language, "")));
    const task = Promise.resolve(previous).catch(() => {})
      .then(() => started).catch(() => {})
      .then(() => this.host.stop(this.root, this.language))
      .finally(() => { if (closingSessions.get(key) === task) closingSessions.delete(key); });
    this.closing = task;
    closingSessions.set(key, task);
    return task;
  }
}

const hostIds = new WeakMap<LspHost, number>();
let nextHostId = 1;
const sessions = new Map<string, LspSession>();
const closingSessions = new Map<string, Promise<void>>();
const revisions=new Map<string,number>(),failures=new Map<string,number>();
const lifecycleListeners=new Map<string,Set<()=>void>>();
interface Recovery { session:LspSession; timer:ReturnType<typeof setTimeout> }
const recoveries=new Map<string,Recovery>();

function lspLog(language:string,reason:string):void{
  appendOutputLine(events.ideOutput,`[LSP ${language}] ${reason}`,MAX_LINES_DEFAULT);
}

/** Retry failures with capped exponential backoff; a late crash must not
 * revive a disabled/closed workspace, or replace a new session. */
function scheduleRecovery(session:LspSession,reason:string):boolean{
  const {host,root,language}=session,key=sessionKey(host,root,language);
  if(!lifecycleListeners.get(key)?.size||sessions.get(key)!==session)return false;
  if(recoveries.has(key))return true;
  const attempt=(failures.get(key)??0)+1;
  failures.set(key,attempt);
  const delay=Math.min(30_000,500*2**Math.min(attempt-1,6));
  lspLog(language,reason);
  lspLog(language,t("Restarting language server in {seconds} s.",{seconds:Math.ceil(delay/1000)}));
  // Stop/await the old generation first (including an in-progress initialize).
  const stopped=session.stop().catch(()=>{});
  const recovery:Recovery={session,timer:setTimeout(async()=>{
    await stopped;
    if(recoveries.get(key)!==recovery)return;
    recoveries.delete(key);
    if(!lifecycleListeners.get(key)?.size)return;
    revisions.set(key,(revisions.get(key)??0)+1);
    lifecycleListeners.get(key)?.forEach(listener=>listener());
  },delay)};
  recoveries.set(key,recovery);
  return true;
}

/** One revision for all views of a language. At recovery, the old extension
 * is removed and a new session opens every editor's current in-memory text,
 * including unsaved edits; no save or document remount is required. */
export function useLspSession(host:LspHost,root:string|undefined,language:string|undefined):LspSession|undefined{
  const key=root&&language?sessionKey(host,root,language):undefined;
  const subscribe=useCallback((listener:()=>void)=>{
    if(!key)return()=>{};
    const listeners=lifecycleListeners.get(key)??new Set();
    lifecycleListeners.set(key,listeners);listeners.add(listener);
    return()=>{
      listeners.delete(listener);
      if(!listeners.size)lifecycleListeners.delete(key);
    };
  },[key]);
  const revision=useSyncExternalStore(subscribe,()=>key?revisions.get(key)??0:0);
  return useMemo(()=>root&&language?lspSession(host,root,language):undefined,[host,root,language,revision]);
}

function sessionKey(host: LspHost, root: string, language: string): string {
  if (!hostIds.has(host)) hostIds.set(host, nextHostId++);
  return `${hostIds.get(host)}\u0000${root}\u0000${language}`;
}

/** The session of `language`'s server for `root` — the same one for every editor asking. */
export function lspSession(host: LspHost, root: string, language: string): LspSession {
  const key = sessionKey(host, root, language);
  const recovering=recoveries.get(key);
  if(recovering)return recovering.session;
  let session = sessions.get(key);
  if (!session) {
    session = new LspSession(host, root, language);
    sessions.set(key, session);
  }
  return session;
}

/** Sessions that the open workspace has already created. File operation
 * registrations belong to these sessions, not to the editor's file types. */
export function activeLspSessions(root:string):readonly LspSession[] {
  return [...sessions.values()].filter(session=>session.root===root);
}

/** Stop the closing workspace's servers, or every server when no root is supplied. */
export async function stopLspSessions(root?: string): Promise<void> {
  for(const [key,recovery] of recoveries){
    if(root===undefined||recovery.session.root===root){
      clearTimeout(recovery.timer);recoveries.delete(key);failures.delete(key);
    }
  }
  const closing = [...sessions.values()].filter((session) => root === undefined || session.root === root);
  for(const session of closing)failures.delete(sessionKey(session.host,session.root,session.language));
  await Promise.all(closing.map((session) => session.stop().catch(() => {})));
}

type DiagnosticListener = (items: readonly Diagnostic[], version: number | undefined, raw: readonly LspDiagnostic[]) => void;
const diagnosticListeners = new WeakMap<LspHost, Map<string, Set<DiagnosticListener>>>();
const watched = new WeakMap<LspHost, Promise<UnlistenFn>>();
const watchedOutput=new WeakMap<LspHost,Promise<UnlistenFn>>();

/** Routes standard server events once per host. */
function watchNotifications(host: LspHost): Promise<UnlistenFn> {
  const running = watched.get(host);
  if (running) return running;
  let output=watchedOutput.get(host);
  if(!output){
    output=host.onOutput(({root,language,line})=>{
      if(sessions.has(sessionKey(host,root,language))||recoveries.has(sessionKey(host,root,language)))lspLog(language,line);
    }).catch(error=>{watchedOutput.delete(host);throw error;});
    watchedOutput.set(host,output);
  }
  const notifications = host.onNotification(({ root, language, method, params }) => {
    if(method==="substrate/serverStopped"){
      const reason=(params as {reason?:string}|null)?.reason;
      sessions.get(sessionKey(host,root,language))?.serverStopped(reason??t("The language server {server} has stopped.",{server:language}));
      return;
    }
    if (method === "workspace/semanticTokens/refresh") {
      sessions.get(sessionKey(host, root, language))?.refreshSemanticTokens();
      return;
    }
    if (method === "workspace/codeLens/refresh") {
      sessions.get(sessionKey(host, root, language))?.refreshCodeLenses();
      return;
    }
    if (method === "workspace/inlayHint/refresh") {
      sessions.get(sessionKey(host, root, language))?.refreshInlayHints();
      return;
    }
    if (method === "window/logMessage" || method === "window/showMessage" || method === "$/progress") {
      sessions.get(sessionKey(host, root, language))?.logNotification(method, params);
      return;
    }
    if (method !== "textDocument/publishDiagnostics") return;
    const { uri, diagnostics, version } = params as { uri: string; diagnostics: LspDiagnostic[]; version?: number };
    const path = pathFromUri(uri);
    if (path === undefined) return;
    const session = sessions.get(sessionKey(host, root, language));
    if (!session?.acceptsDiagnostics(path, version)) return;
    const key = diagnosticsKey(host, root, language, path);
    const items = toDiagnostics(path, diagnostics ?? [], language);
    setDiagnostics(key, items);
    diagnosticListeners.get(host)?.get(key)?.forEach((receive) => receive(items, version, diagnostics ?? []));
  }).catch((failure) => {
    watched.delete(host);
    throw failure;
  });
  const watching=Promise.all([notifications,output.catch(()=>()=>{})]).then(([notificationOff])=>notificationOff);
  watched.set(host, watching);
  return watching;
}
