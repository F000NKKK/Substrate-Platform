import type { LspSession } from "./lspSession";
import { pathFromUri } from "./uri";
import type { LspPosition, LspRange } from "./convert";

/** The protocol's declaration identity and exact (one-based) navigation coordinates. */
export interface WorkspaceSymbolHit {
  readonly name: string;
  readonly kind: number;
  readonly container?: string;
  readonly deprecated: boolean;
  readonly path: string;
  readonly relativePath: string;
  readonly line: number;
  readonly column: number;
  readonly language: string;
}

export type WorkspaceSymbolSession = Pick<LspSession, "root" | "language" | "start" | "request">;

export interface WorkspaceSymbolSearchResult {
  readonly providers: number;
  readonly failed: number;
  readonly hits: readonly WorkspaceSymbolHit[];
}

interface WireSymbol {
  name?: unknown;
  kind?: unknown;
  containerName?: unknown;
  deprecated?: unknown;
  tags?: unknown;
  location?: { uri?: unknown; range?: LspRange };
}

/** A search result must stay within the requested project, including after URI
 * decoding. Windows comparisons ignore path case; POSIX names retain it. */
function relativePath(root: string, path: string): string | undefined {
  const windows = /^[A-Za-z]:[\\/]/.test(root);
  if (!windows && !root.startsWith("/")) return undefined;
  const slash = (value: string) => windows ? value.replace(/\\/g, "/") : value;
  const base = slash(root).replace(/\/+$/, "");
  const target = slash(path);
  const comparable = (value: string) => windows ? value.toLowerCase() : value;
  if (!comparable(target).startsWith(comparable(base + "/"))) return undefined;
  const relative = target.slice(base.length + 1);
  if (!relative || relative.includes("\0") || relative.split("/").some(part => !part || part === "." || part === "..")) return undefined;
  return relative;
}

function position(value: LspPosition | undefined): value is LspPosition {
  return !!value && Number.isSafeInteger(value.line) && value.line >= 0 && value.line < Number.MAX_SAFE_INTEGER
    && Number.isSafeInteger(value.character) && value.character >= 0 && value.character < Number.MAX_SAFE_INTEGER;
}

function validRange(range: LspRange | undefined): range is LspRange {
  return !!range && position(range.start) && position(range.end)
    && (range.end.line > range.start.line || (range.end.line === range.start.line && range.end.character >= range.start.character));
}

/** Normalize both SymbolInformation and WorkspaceSymbol with resolved ranges.
 * This client does not advertise lazy location resolution; an unresolved
 * URI-only result cannot safely navigate to an arbitrary line. */
export function workspaceSymbolHits(root: string, language: string, response: unknown): WorkspaceSymbolHit[] {
  if (!Array.isArray(response)) return [];
  const result: WorkspaceSymbolHit[] = [];
  for (const raw of response) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as WireSymbol;
    if (typeof item.name !== "string" || !item.name.trim() || typeof item.kind !== "number"
      || !Number.isSafeInteger(item.kind) || item.kind < 1 || typeof item.location?.uri !== "string"
      || !validRange(item.location.range)) continue;
    const path = pathFromUri(item.location.uri);
    const relative = path && relativePath(root, path);
    if (!path || !relative) continue;
    result.push({
      name: item.name, kind: item.kind, container: typeof item.containerName === "string" ? item.containerName : undefined,
      deprecated: item.deprecated === true || (Array.isArray(item.tags) && item.tags.includes(1)),
      path, relativePath: relative, line: item.location.range.start.line + 1, column: item.location.range.start.character + 1, language,
    });
  }
  return result;
}

type SessionResponse = { supported?: boolean; failed?: boolean; hits?: WorkspaceSymbolHit[] };
interface SearchQueue {
  tail: Promise<SessionResponse>;
  retryAfter: number;
}
const searchQueues = new WeakMap<WorkspaceSymbolSession, SearchQueue>();
const START_RETRY_MS = 5_000;

/** A slow indexer should not accumulate a workspace/symbol request for every
 * keystroke. Serialize only symbol searches on this session, and check the
 * caller's cancellation again just before starting or dispatching. Other
 * LSP methods and other language servers remain independent. */
function querySession(session: WorkspaceSymbolSession, root: string, query: string, signal: AbortSignal): Promise<SessionResponse> {
  let queue = searchQueues.get(session);
  if (!queue) {
    queue = { tail: Promise.resolve({}), retryAfter: 0 };
    searchQueues.set(session, queue);
  }
  const state = queue;
  const task = state.tail.then(async (): Promise<SessionResponse> => {
    if (signal.aborted) return {};
    if (Date.now() < state.retryAfter) return { failed: true };
    let caps: { workspaceSymbolProvider?: unknown } | null;
    try {
      caps = await session.start() as typeof caps;
    } catch {
      // Missing optional executables can otherwise produce a fresh startup
      // error on every keystroke. A new session (e.g. after restart) is free
      // to start immediately, and a request failure is never throttled.
      state.retryAfter = Date.now() + START_RETRY_MS;
      return { failed: true };
    }
    state.retryAfter = 0;
    const provider = caps?.workspaceSymbolProvider;
    if (signal.aborted || !(provider === true || (provider !== null && typeof provider === "object" && !Array.isArray(provider)))) return {};
    try {
      const response = await session.request<unknown>("workspace/symbol", { query });
      return { supported: true, hits: workspaceSymbolHits(root, session.language, response) };
    } catch {
      return { failed: true };
    }
  });
  state.tail = task;
  return task;
}

/** Query only sessions belonging to this project and advertising the standard
 * workspaceSymbolProvider capability. One failing server must not hide the
 * results of another, and a superseded request cannot return stale results. */
export async function searchWorkspaceSymbols(
  root: string, query: string, sessions: readonly WorkspaceSymbolSession[], signal: AbortSignal,
): Promise<WorkspaceSymbolSearchResult | undefined> {
  if (signal.aborted) return undefined;
  if (!query.trim()) return { providers: 0, failed: 0, hits: [] };
  const responses = await Promise.all([...new Set(sessions)].filter(session => session.root === root)
    .map(session => querySession(session, root, query, signal)));
  if (signal.aborted) return undefined;
  const unique = new Map<string, WorkspaceSymbolHit>();
  for (const hit of responses.flatMap(response => response.hits ?? [])) {
    const relative = /^[A-Za-z]:[\\/]/.test(root) ? hit.relativePath.toLowerCase() : hit.relativePath;
    const key = JSON.stringify([relative, hit.line, hit.column, hit.kind, hit.name]);
    if (!unique.has(key)) unique.set(key, hit);
  }
  return {
    providers: responses.filter(response => response.supported).length,
    failed: responses.filter(response => response.failed).length,
    hits: [...unique.values()],
  };
}

/** Standard LSP SymbolKind values for a type-oriented search filter. */
export function isWorkspaceType(kind: number): boolean {
  return [2, 3, 4, 5, 10, 11, 23, 26].includes(kind);
}
