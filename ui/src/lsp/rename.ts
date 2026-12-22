import { Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { exactPositionOffset, type LspRange } from "./convert";
import { pathFromUri, uriFromPath } from "./uri";
import { t } from "../infra/i18n/i18n";
import type { SymbolRange } from "./languageSymbols";

export interface TextBatchFile { path: string; expected: string; replacement: string }
export interface WorkspaceTextHost {
  read(path: string): Promise<string>;
  replace(files: readonly TextBatchFile[]): Promise<void>;
  /** Optional, negotiated exclusive new-file creation. */
  create?(path: string, contents: string): Promise<void>;
}
export interface DiskRenameBuffer {
  readonly path: string;
  readonly raw: string;
  readonly lineStarts: readonly number[];
  readonly host: WorkspaceTextHost;
  readonly semantic?: readonly SymbolRange[];
}
export interface RenameBuffer {
  readonly view: EditorView;
  readonly doc: Text;
  readonly version: number | undefined;
  readonly disk?: DiskRenameBuffer;
}

export interface RenameDocumentEdit extends RenameBuffer {
  readonly uri: string;
  /** Preview-only resource creation; never passed to ordinary text replacement. */
  readonly created?: boolean;
  /** Semantic tokens from an analyzer for the proposed complete source. */
  readonly proposedSemantic?: readonly SymbolRange[];
  readonly changes: readonly { from: number; to: number; insert: string }[];
}
/** The same normalized full document used by the preview renderer and analyzer. */
export function proposedDocument(edit:RenameDocumentEdit):Text {
  let changed=edit.doc;
  for(const change of [...edit.changes].reverse()){
    changed=changed.replace(change.from,change.to,Text.of(change.insert.split(/\r\n|\r|\n/)));
  }
  return changed;
}

export interface RenamePreparation {
  readonly placeholder: string;
  readonly current?: () => boolean;
  rename(newName: string): Promise<readonly RenameDocumentEdit[] | null>;
}

export function unchanged(buffer: RenameBuffer): boolean {
  if (buffer.disk) return true;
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

/** Read the list of file text edits before performing any filesystem reads.
 * File create/delete/rename and annotated changes remain unsupported. */
export function renameTargets(response: unknown): readonly {uri:string;version:unknown;edits:unknown[]}[] | null {
  if (response === null) return null;
  const value = object(response);
  const unsupported = () => new Error(t("Rename contains unsupported or stale file changes."));
  if (!value) throw unsupported();
  const targets:{uri:string;version:unknown;edits:unknown[]}[]=[];
  const used=new Set<string>();
  function add(uri:unknown,version:unknown,edits:unknown){
    if(typeof uri!=="string"||!Array.isArray(edits))throw unsupported();
    const path=pathFromUri(uri),key=path===undefined?undefined:uriFromPath(path);
    if(!key||used.has(key))throw unsupported();
    used.add(key);
    targets.push({uri:key,version,edits});
  }
  if(value.documentChanges!==undefined){
    if(!Array.isArray(value.documentChanges))throw unsupported();
    for(const change of value.documentChanges){
      const item=object(change),document=object(item?.textDocument);
      if(!document||item?.kind!==undefined)throw unsupported();
      add(document.uri,document.version,item?.edits);
    }
  }else{
    const changes=object(value.changes);
    if(!changes)throw unsupported();
    for(const [uri,edits] of Object.entries(changes))add(uri,undefined,edits);
  }
  return targets;
}

/** Preserve original bytes and translate normalized CodeMirror UTF-16
 * offsets back to the real file, including CRLF and mixed line endings. */
export function diskRenameBuffer(view: EditorView,path:string,raw:string,host:WorkspaceTextHost,version:number):RenameBuffer{
  const starts=[0];
  const lines=raw.split(/\r\n|\r|\n/);
  for(const match of raw.matchAll(/\r\n|\r|\n/g))starts.push(match.index!+match[0].length);
  return {view,doc:Text.of(lines),version,disk:{path,raw,lineStarts:starts,host}};
}

export function diskReplacement(edit:RenameDocumentEdit):TextBatchFile|undefined{
  const disk=edit.disk;
  if(!disk)return;
  const offset=(at:number)=>{const line=edit.doc.lineAt(at);return disk.lineStarts[line.number-1]+at-line.from;};
  let replacement=disk.raw;
  for(const change of [...edit.changes].reverse()){
    replacement=replacement.slice(0,offset(change.from))+change.insert+replacement.slice(offset(change.to));
  }
  return {path:disk.path,expected:disk.raw,replacement};
}

/** Convert the standard WorkspaceEdit without side effects. Every target
 * must have a checked open or disk snapshot; documentChanges takes precedence. */
export function renameWorkspaceEdit(
  response: unknown, buffers: ReadonlyMap<string, RenameBuffer>,
): readonly RenameDocumentEdit[] | null {
  const targets=renameTargets(response);
  if(!targets)return null;
  const unsupported = () => new Error(t("Rename contains unsupported or stale file changes."));
  const result: RenameDocumentEdit[] = [];
  for(const {uri:key,version,edits} of targets){
    const buffer=buffers.get(key);
    if(!buffer||!unchanged(buffer)||(version!==null&&version!==undefined&&version!==buffer.version))throw unsupported();
    const changes = edits.map(edit => {
      const item = object(edit);
      const range = object(item?.range) as unknown as LspRange | undefined;
      const from = exactPositionOffset(buffer.doc, range?.start), to = exactPositionOffset(buffer.doc, range?.end);
      if (from === undefined || to === undefined || from > to || typeof item?.newText !== "string" || item.annotationId !== undefined || (item.insertTextFormat !== undefined && item.insertTextFormat !== 1)) throw unsupported();
      return { from, to, insert: item.newText };
    }).sort((a, b) => a.from - b.from || a.to - b.to);
    for (let n = 1; n < changes.length; n++) if (changes[n - 1].to > changes[n].from || changes[n - 1].from === changes[n].from) throw unsupported();
    if (changes.length) result.push({ ...buffer, uri:key, changes });
  }
  return result;
}
