import { useSyncExternalStore } from "react";
import { Channel } from "@tauri-apps/api/core";
import { substrate } from "../infra/host/host.generated";
import { invokeCommand } from "../infra/host/invokeCommand";

// Find Results' contents — module-level, like the Output buffers: a search
// is started from the Find and Replace window and shown by the Find Results
// tool window, two unrelated parts of the dock tree, and keeps streaming in
// while either is closed.

/** Where Find and Replace looks: the document in front, every open one, or the whole project. */
export const LOOK_IN = { current: "current", open: "open", project: "project" } as const;
export type LookIn = (typeof LOOK_IN)[keyof typeof LOOK_IN];

/** The host's search scopes (`search::Scope`): the project's files, or only the documents sent. */
const SCOPE = { project: "project", documents: "documents" } as const;

/** The host's scope for `lookIn`. */
export function scopeOf(lookIn: LookIn): string {
  return lookIn === LOOK_IN.project ? SCOPE.project : SCOPE.documents;
}

export interface FindQuery {
  pattern: string;
  matchCase: boolean;
  wholeWord: boolean;
  regex: boolean;
  fileMask: string;
  /** Also search the code the product generates (its search layout says where). */
  includeGenerated?: boolean;
}

/** An open editor's buffer, searched instead of its file on disk. */
export interface OpenDocument {
  path: string;
  text: string;
}

export interface FindHit {
  line: number;
  column: number;
  text: string;
  ranges: [number, number][];
}

export interface FileResult {
  path: string;
  relPath: string;
  hits: FindHit[];
}

export interface FindSummary {
  matchingLines: number;
  matchingFiles: number;
  filesSearched: number;
  truncated: boolean;
  cancelled: boolean;
}

export interface ReplaceSummary {
  documents: { path: string; text: string; count: number }[];
  files: { path: string; count: number }[];
  total: number;
  errors: string[];
}

export interface FindResultsState {
  /** What was searched for, as the panel's caption shows it. */
  caption: string;
  files: FileResult[];
  running: boolean;
  summary: FindSummary | null;
  /** Set after a Replace All: per-file counts instead of hits. */
  replaced: { path: string; relPath: string; count: number }[] | null;
  replacedTotal: number;
  error: string | null;
  /** Old coordinates must not be used while the same search is refreshed. */
  stale: boolean;
  /** Semantic location results, rather than a text-search summary. */
  references: { id: number; count: number; kind?: "locations" } | null;
}

export interface ReferenceHit extends FindHit {
  path: string;
}

const EMPTY: FindResultsState = { caption: "", files: [], running: false, summary: null, replaced: null, replacedTotal: 0, error: null, stale: false, references: null };

let state: FindResultsState = EMPTY;
const subscribers = new Set<() => void>();
let nextSearchId = 1;
let currentSearch = 0;
let referenceAbort: AbortController | undefined;
type FindOptions = { caption: string; root: string | null; lookIn: LookIn; query: FindQuery; documents: OpenDocument[] };
let lastFind: FindOptions | undefined;
let refreshReferences: (()=>boolean) | undefined;
let changeEpoch=0, referenceEpoch=0;

function set(next: Partial<FindResultsState>) {
  state = { ...state, ...next };
  subscribers.forEach((notify) => notify());
}

export function getFindResults(): FindResultsState { return state; }

export function useFindResults(): FindResultsState {
  return useSyncExternalStore(
    (notify) => {
      subscribers.add(notify);
      return () => subscribers.delete(notify);
    },
    () => state,
  );
}

export function clearFindResults(): void {
  cancelFind();
  currentSearch = 0;
  lastFind = undefined;
  set(EMPTY);
}

/** Search results are snapshots; disable their old coordinates immediately. */
export function markFindResultsStale(): void {
  if (!state.caption || state.replaced) return;
  changeEpoch++;
  if(!state.stale)set({ stale: true });
}

/** Repeat only a read-only text search in the original scope. Never rerun Replace
 * All or resolve a previous semantic query at a different cursor position. */
export function refreshFindResults(root:string|null,documents:OpenDocument[]):boolean {
  if(!state.stale || state.replaced)return false;
  if(state.references)return refreshReferences?.()??false;
  const previous = lastFind;
  if (!previous || previous.root !== root) return false;
  let next = documents;
  if (previous.lookIn === LOOK_IN.current) {
    const paths = new Set(previous.documents.map(doc=>doc.path));
    next=documents.filter(doc=>paths.has(doc.path));
    if(next.length!==paths.size)return false;
  }
  void runFind({...previous, documents:next});
  return true;
}

/** Stops the running search; what it found so far stays listed. */
export function cancelFind(): void {
  lastFind = undefined;
  refreshReferences = undefined;
  if (!state.running) return;
  if (state.references) {
    referenceAbort?.abort();
    referenceAbort = undefined;
    currentSearch = 0;
    set({ running: false });
  } else void invokeCommand(substrate.search.findCancel);
}

interface FindBatch {
  files: FileResult[];
}

/** Find All: replaces Find Results' contents with a new search, streaming files in as they're found. */
export async function runFind(options: FindOptions): Promise<void> {
  lastFind = options;
  refreshReferences=undefined;
  referenceAbort?.abort();
  referenceAbort = undefined;
  const searchId = nextSearchId++;
  currentSearch = searchId;
  set({ ...EMPTY, caption: options.caption, running: true });
  const onBatch = new Channel<FindBatch>();
  onBatch.onmessage = (batch) => {
    if (currentSearch === searchId) set({ files: [...state.files, ...batch.files] });
  };
  try {
    const summary = await invokeCommand<FindSummary>(substrate.search.findInFiles, {
      request: {
        searchId,
        root: options.root,
        scope: scopeOf(options.lookIn),
        query: options.query,
        documents: options.documents,
      },
      onBatch,
    });
    // Channel messages are delivered in order, but may still be in flight
    // when the command resolves.
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (currentSearch === searchId) set({ running: false, summary });
  } catch (err) {
    if (currentSearch === searchId) set({ running: false, error: String(err) });
  }
}

function relativeTo(root: string | null, path: string): string {
  if (!root) return path;
  const base = root.replace(/\\/g, "/").replace(/\/$/, "");
  const normalized = path.replace(/\\/g, "/");
  return normalized.startsWith(base + "/") ? normalized.slice(base.length + 1) : path;
}

/** Shows a Replace All's outcome in Find Results. */
export function showReplaceResults(caption: string, root: string | null, summary: ReplaceSummary): void {
  lastFind = undefined;
  refreshReferences=undefined;
  referenceAbort?.abort();
  referenceAbort = undefined;
  currentSearch = 0;
  const replaced = [...summary.documents, ...summary.files]
    .map((f) => ({ path: f.path, relPath: relativeTo(root, f.path), count: f.count }))
    .sort((a, b) => a.relPath.localeCompare(b.relPath));
  set({ ...EMPTY, caption, replaced, replacedTotal: summary.total, error: summary.errors.length ? summary.errors.join("\n") : null });
}

/** A semantic search shares the existing results panel and cancellation/order
 * semantics, but never claims a text match or an unknown number of files scanned. */
export function beginReferenceSearch(caption: string, kind?: "locations", refresh?:()=>boolean, preservePanel=false): { id: number; signal: AbortSignal } {
  const prior=preservePanel && state.references ? {references:state.references,files:state.files} : undefined;
  cancelFind();
  const id = nextSearchId++;
  currentSearch = id;
  referenceAbort = new AbortController();
  refreshReferences=refresh;
  referenceEpoch=changeEpoch;
  set({ ...EMPTY, caption, running: true, ...(prior?{files:prior.files,stale:true}:{}),
    references: { id:prior?.references.id??id, count:prior?.references.count??0, ...(kind ? { kind } : {}) } });
  return { id, signal: referenceAbort.signal };
}

export function completeReferenceSearch(id: number, root: string | null, hits: readonly ReferenceHit[]): void {
  if (currentSearch !== id) return;
  referenceAbort = undefined;
  const files = new Map<string, FileResult>();
  for (const { path, ...hit } of hits) {
    let file = files.get(path);
    if (!file) {
      file = { path, relPath: relativeTo(root, path), hits: [] };
      files.set(path, file);
    }
    file.hits.push(hit);
  }
  const groups = [...files.values()].sort((a,b) => a.relPath.localeCompare(b.relPath));
  for (const file of groups) file.hits.sort((a,b) => a.line-b.line || a.column-b.column);
  set({ running: false, files: groups, stale:referenceEpoch!==changeEpoch, references: { id:state.references?.id??id, count: hits.length, ...(state.references?.kind ? { kind: state.references.kind } : {}) } });
}

export function failReferenceSearch(id: number, error: string): void {
  if (currentSearch === id) {
    referenceAbort = undefined;
    set({ running: false, error });
  }
}
