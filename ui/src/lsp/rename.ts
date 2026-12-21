import type { Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { exactPositionOffset, type LspRange } from "./convert";
import { pathFromUri, uriFromPath } from "./uri";
import { t } from "../infra/i18n/i18n";

export interface RenameBuffer {
  readonly view: EditorView;
  readonly doc: Text;
  readonly version: number | undefined;
}

export interface RenameDocumentEdit extends RenameBuffer {
  readonly uri: string;
  readonly changes: readonly { from: number; to: number; insert: string }[];
}
export interface RenamePreparation {
  readonly placeholder: string;
  readonly current?: () => boolean;
  rename(newName: string): Promise<readonly RenameDocumentEdit[] | null>;
}

export function unchanged(buffer: RenameBuffer): boolean {
  return buffer.view.dom.isConnected && buffer.view.state.doc === buffer.doc && !buffer.view.state.readOnly;
}

function object(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

export function renamePlaceholder(doc: Text, result: unknown, fallback?: string): string | undefined {
  const value = object(result);
  if (!value) return undefined;
  if (value.defaultBehavior === true) return fallback;
  const range = object(value.range ?? value) as unknown as LspRange | undefined;
  const from = exactPositionOffset(doc, range?.start), to = exactPositionOffset(doc, range?.end);
  if (from === undefined || to === undefined || from >= to) return undefined;
  return typeof value.placeholder === "string" ? value.placeholder : doc.sliceString(from, to);
}

/** Convert the standard WorkspaceEdit without side effects. The initial editor
 * implementation supports text changes to open documents only. Refuse file
 * creation/deletion, closed buffers and stale/overlapping ranges as a whole,
 * rather than partly renaming a project. DocumentChanges takes precedence. */
export function renameWorkspaceEdit(
  response: unknown, buffers: ReadonlyMap<string, RenameBuffer>,
): readonly RenameDocumentEdit[] | null {
  if (response === null) return null;
  const value = object(response);
  const unsupported = () => new Error(t("Rename contains unsupported or stale file changes."));
  if (!value) throw unsupported();
  const result: RenameDocumentEdit[] = [];
  const used = new Set<string>();
  function add(uri: unknown, version: unknown, edits: unknown) {
    if (typeof uri !== "string" || !Array.isArray(edits)) throw unsupported();
    const path = pathFromUri(uri);
    const key = path === undefined ? undefined : uriFromPath(path);
    const buffer = key === undefined ? undefined : buffers.get(key);
    if (!key || !buffer || used.has(key) || !unchanged(buffer) || (version !== null && version !== undefined && version !== buffer.version)) throw unsupported();
    used.add(key);
    const changes = edits.map(edit => {
      const item = object(edit);
      const range = object(item?.range) as unknown as LspRange | undefined;
      const from = exactPositionOffset(buffer.doc, range?.start), to = exactPositionOffset(buffer.doc, range?.end);
      if (from === undefined || to === undefined || from > to || typeof item?.newText !== "string" || item.annotationId !== undefined) throw unsupported();
      return { from, to, insert: item.newText };
    }).sort((a, b) => a.from - b.from || a.to - b.to);
    for (let n = 1; n < changes.length; n++) if (changes[n - 1].to > changes[n].from || changes[n - 1].from === changes[n].from) throw unsupported();
    if (changes.length) result.push({ ...buffer, uri:key, changes });
  }
  if (value.documentChanges !== undefined) {
    if (!Array.isArray(value.documentChanges)) throw unsupported();
    for (const change of value.documentChanges) {
      const item = object(change), document = object(item?.textDocument);
      if (!document || item?.kind !== undefined) throw unsupported();
      add(document.uri, document.version, item?.edits);
    }
  } else {
    const changes = object(value.changes);
    if (!changes) throw unsupported();
    for (const [uri, edits] of Object.entries(changes)) add(uri, undefined, edits);
  }
  return result;
}
