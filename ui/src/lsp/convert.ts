// The protocol's shapes as the editor and the Error List take them. Only
// what's read here is typed: a server's JSON is otherwise passed along.

import { pickedCompletion, snippet, type Completion } from "@codemirror/autocomplete";
import type { EditorState, Text } from "@codemirror/state";
import { completionDocumentation } from "./completionDocumentation";
import { snippetTemplate } from "./snippetTemplate";
import { presentCompletion } from "./completionPresentation";
import { semanticTokenRole } from "./semanticTokens";
import type { DocumentationSymbol } from "./documentationSymbol";
import type { SymbolRole } from "./languageSymbols";
import type { Diagnostic, DiagnosticSeverity } from "../infra/diagnostics";
import type { FileOpenRequest } from "../documents/fileOpenBus";
import { pathFromUri } from "./uri";

/** A zero-based line and UTF-16 column — what CodeMirror's offsets count too. */
export interface LspPosition {
  line: number;
  character: number;
}

export interface LspRange {
  start: LspPosition;
  end: LspPosition;
}

export interface LspLocation {
  uri: string;
  range: LspRange;
}

export interface LspLocationLink {
  targetUri: string;
  targetRange: LspRange;
  targetSelectionRange?: LspRange;
}

export interface LspMarkupContent {
  kind: "markdown" | "plaintext";
  value: string;
}

/** A string, `{ language, value }`, or markup — what hover and documentation hold. */
export type LspMarkup = string | LspMarkupContent | { language: string; value: string };

export interface LspDiagnostic {
  range: LspRange;
  severity?: number;
  code?: string | number;
  codeDescription?: { href: string };
  source?: string;
  message: string;
}

export interface LspCompletionItem {
  label: string;
  labelDetails?: { detail?: string; description?: string };
  data?: unknown;
  kind?: number;
  tags?: number[];
  deprecated?: boolean;
  detail?: string;
  documentation?: LspMarkup;
  filterText?: string;
  sortText?: string;
  insertText?: string;
  insertTextFormat?: number;
  textEditText?: string;
  textEdit?: { newText: string; range?: LspRange; insert?: LspRange; replace?: LspRange };
  additionalTextEdits?: { range: LspRange; newText: string }[];
}

interface LspCompletionDefaults {
  editRange?: LspRange | { insert: LspRange; replace: LspRange };
  data?: unknown;
}

export type LspCompletionResult = LspCompletionItem[] | {
  isIncomplete?: boolean;
  itemDefaults?: LspCompletionDefaults;
  items: LspCompletionItem[];
} | null;

/** Expand the list's advertised defaults before rendering or resolving any item.
 * Explicit values, including an opaque null data value, take precedence. */
function completionItems(result: LspCompletionResult): LspCompletionItem[] {
  if (result === null) return [];
  if (Array.isArray(result)) return result;
  const defaults = result.itemDefaults;
  if (!defaults) return result.items;
  return result.items.map(item => {
    const range = defaults.editRange;
    const textEdit = item.textEdit ?? (range ? {
      ...("start" in range ? { range } : range),
      newText: item.textEditText ?? item.label,
    } : undefined);
    return { ...item, textEdit, data: item.data === undefined ? defaults.data : item.data };
  });
}

export interface LspHover {
  contents: LspMarkup | LspMarkup[];
  range?: LspRange;
}

/** A valid line-relative UTF-16 boundary, not the middle of a surrogate pair. */
export function validUtf16Boundary(line: string, character: number): boolean {
  if (!Number.isSafeInteger(character) || character < 0 || character > line.length) return false;
  const unit = line.charCodeAt(character);
  const previous = line.charCodeAt(character - 1);
  return !(unit >= 0xdc00 && unit <= 0xdfff && previous >= 0xd800 && previous <= 0xdbff);
}

/** Exact offset of a protocol position; invalid lines, columns and split
 * surrogate pairs must not be clamped to a different source character. */
export function exactPositionOffset(doc: Text, pos: LspPosition | undefined): number | undefined {
  if (!pos || !Number.isSafeInteger(pos.line) || pos.line < 0 || pos.line >= doc.lines) return undefined;
  const line = doc.line(pos.line + 1);
  return validUtf16Boundary(line.text, pos.character) ? line.from + pos.character : undefined;
}

/** The offset of `position` in `doc`, clamped into it. */
export function toOffset(doc: Text, position: LspPosition): number {
  const line = doc.line(Math.min(Math.max(0, position.line), doc.lines - 1) + 1);
  return line.from + Math.min(Math.max(0, position.character), line.length);
}

export function toPosition(doc: Text, offset: number): LspPosition {
  const line = doc.lineAt(offset);
  return { line: line.number - 1, character: offset - line.from };
}

const SEVERITY: Record<number, DiagnosticSeverity> = { 1: "error", 2: "warning", 3: "message", 4: "message" };

/** A `publishDiagnostics` list for `path` as Error List entries (1-based, end column exclusive). */
export function toDiagnostics(path: string, items: readonly LspDiagnostic[], tool?: string): Diagnostic[] {
  return items.map((d) => ({
    severity: SEVERITY[d.severity ?? 1] ?? "error",
    message: d.message,
    code: d.code === undefined ? undefined : String(d.code),
    codeHref: d.codeDescription?.href,
    file: path,
    line: d.range.start.line + 1,
    column: d.range.start.character + 1,
    endLine: d.range.end.line + 1,
    endColumn: d.range.end.character + 1,
    tool: d.source ?? tool,
    origin: "live",
  }));
}

/** The protocol's `CompletionItemKind`s as CodeMirror's completion types (its icons). */
const COMPLETION_TYPE: Record<number, string> = {
  1: "text",
  2: "method",
  3: "function",
  4: "function",
  5: "property",
  6: "variable",
  7: "class",
  8: "interface",
  9: "namespace",
  10: "property",
  12: "constant",
  13: "enum",
  14: "keyword",
  15: "text",
  20: "enum",
  21: "constant",
  22: "class",
  23: "keyword",
  25: "type_parameter",
};

/** The text of hover contents or documentation — Markdown left as the server wrote it. */
export function markupText(markup: LspMarkup | LspMarkup[] | undefined): string {
  if (markup === undefined) return "";
  if (Array.isArray(markup)) return markup.map(markupText).filter(Boolean).join("\n\n");
  if (typeof markup === "string") return markup;
  if ("kind" in markup) return markup.value;
  return "```" + markup.language + "\n" + markup.value + "\n```";
}

function companionEdits(doc: Text, edits: LspCompletionItem["additionalTextEdits"], left: number, right: number) {
  if (edits !== undefined && !Array.isArray(edits)) return;
  const changes = [];
  for (const edit of edits ?? []) {
    if (!edit || typeof edit.newText !== "string") return;
    const from = exactPositionOffset(doc, edit.range?.start);
    const to = exactPositionOffset(doc, edit.range?.end);
    if (from === undefined || to === undefined || to < from || from === left || (from < right && to > left)) return;
    changes.push({ from, to, insert: edit.newText });
  }
  changes.sort((a, b) => a.from - b.from);
  for (let i = 1; i < changes.length; i++) {
    if (changes[i].from === changes[i - 1].from || changes[i].from < changes[i - 1].to) return;
  }
  return changes;
}

const COMPLETION_SYMBOL_ROLES: Readonly<Partial<Record<number, SymbolRole>>> = {
  2: "method", 3: "method", 5: "property", 6: "variable", 7: "type",
  8: "type", 10: "property", 13: "enum", 20: "enum_variant", 21: "constant",
  22: "type", 25: "type_parameter",
};

/** CompletionItemKind has no Macro (or Lifetime) category. Honor an explicit
 * semantic token type in the server's opaque data; rust-analyzer also returns
 * an unambiguous macro declaration in its LSP detail rather than a new kind.
 * No source text, naming convention, or editor language is inspected. */
function completionRole(item: LspCompletionItem): SymbolRole | undefined {
  const role = semanticTokenRole((item.data as { semanticTokenType?: unknown } | null)?.semanticTokenType);
  if (role) return role;
  const name = item.filterText ?? item.label.replace(/!$/, "");
  if (item.kind === 3 && [item.detail, item.labelDetails?.description].some(
    detail => detail?.trim() === "macro_rules! " + name || detail?.trim() === "macro " + name
  )) return "macro";
  return item.kind === undefined ? undefined : COMPLETION_SYMBOL_ROLES[item.kind];
}

type ResolveCompletion = (item: LspCompletionItem) => Promise<LspCompletionItem | null>;

/** A resolve reply may enrich the information pane, never modify the original edit. */
function isDeprecated(item: LspCompletionItem): boolean {
  return item.deprecated === true || (Array.isArray(item.tags) && item.tags.includes(1));
}

function completionInfo(item: LspCompletionItem, symbol: DocumentationSymbol | undefined, declaration: string | undefined, resolve?: ResolveCompletion, editor?: () => EditorState, sources?: () => readonly EditorState[]): Completion["info"] {
  const documentation = markupText(item.documentation).trim() ? item.documentation : undefined;
  const render = (header: string | undefined, docs: LspMarkup | undefined) => {
    const state = editor?.();
    return completionDocumentation(item.label, header, docs, state, symbol, sources?.() ?? (state ? [state] : []), isDeprecated(item));
  };
  if (documentation || !resolve) {
    return declaration || documentation ? () => render(declaration, documentation) : undefined;
  }
  let resolved: Promise<LspCompletionItem | null> | undefined;
  return async () => {
    const reply = await (resolved ??= resolve(item).catch(() => null));
    const docs = markupText(reply?.documentation).trim() ? reply?.documentation : undefined;
    return render(reply?.detail?.trim() || declaration, docs);
  };
}

/** One popup range, but each item applies exactly its own server edit. */
export function toCompletions(
  doc: Text, result: LspCompletionResult, from: number, cursor: number, resolve?: ResolveCompletion, editor?: () => EditorState, sources?: () => readonly EditorState[],
) {
  const items = completionItems(result);
  let start = cursor;
  const labelCounts = new Map<string, number>();
  for (const { label } of items) labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
  const options: Completion[] = [];
  for (const item of items) {
    const edit = item.textEdit;
    const range = edit?.range ?? edit?.replace ?? edit?.insert;
    const left = range ? exactPositionOffset(doc, range.start) : from;
    const right = range ? exactPositionOffset(doc, range.end) : cursor;
    if (left === undefined || right === undefined || left > cursor || right < cursor) continue;
    const insert = edit?.newText ?? item.insertText ?? item.label;
    if (typeof insert !== "string") continue;
    const extras = companionEdits(doc, item.additionalTextEdits, left, right);
    if (!extras) continue;
    const template = item.insertTextFormat === 2
      ? snippetTemplate(insert, doc.toString() + extras.map(edit => edit.insert).join("")) : undefined;
    if (item.insertTextFormat === 2 && template === undefined) continue;
    const applySnippet = template !== undefined ? snippet(template.template) : null;
    start = Math.min(start, left);
    const label = item.filterText ?? item.label;
    const kind = completionRole(item);
    const deprecated = isDeprecated(item);
    const symbol = kind ? { spelling: kind === "macro" ? item.label.replace(/!$/, "") : item.label, kind, labelSuffix: item.labelDetails?.detail, ...(deprecated ? { deprecated: true } : {}) } : undefined;
    const declaration = item.detail?.trim() || item.labelDetails?.description?.trim();
    const option: Completion = {
      label,
      displayLabel: label === item.label ? undefined : item.label,
      sortText: item.sortText,
      type: kind === "macro" || kind === "type_parameter" || kind === "lifetime" || kind === "label" ? kind : item.kind === undefined ? undefined : COMPLETION_TYPE[item.kind],
      detail: item.labelDetails?.detail || ((labelCounts.get(item.label) ?? 0) > 1 ? item.detail : undefined),
      info: completionInfo(item, symbol, declaration, resolve, editor, sources),
      apply(view, completion) {
        if (view.state.doc !== doc || view.state.readOnly) return;
        if (applySnippet && template) {
          // Instantiate after mapping the range through the companion edits.
          // Compose one ChangeSet; snippet field effects already refer to
          // final coordinates and must not be remapped a second time.
          const before = view.state;
          const imports = before.changes(extras);
          const intermediate = before.update({ changes: imports,
            selection: { anchor: imports.mapPos(cursor, 1) }, filter: false }).state;
          applySnippet({ state: intermediate, dispatch(transaction) {
            if (view.state !== before || !transaction.docChanged) return;
            const decoded: { from: number; to: number; insert: string }[] = [];
            transaction.changes.iterChanges((from, to, _newFrom, _newTo, text) => {
              decoded.push({ from, to, insert: template.restore(text.toString()) });
            });
            const restored = intermediate.changes(decoded);
            const changes = imports.compose(restored);
            const selection = transaction.newSelection;
            const completionSpec = {
              changes, selection, annotations: pickedCompletion.of(completion),
              userEvent: "input.complete", scrollIntoView: transaction.scrollIntoView,
            };
            // Check filters before introducing position-sensitive effects.
            const checked = before.update(completionSpec);
            if (!checked.newDoc.eq(changes.apply(before.doc)) || !checked.newSelection.eq(selection)) return;
            view.dispatch(before.update({ ...completionSpec, effects: transaction.effects, filter: false }));
          } }, completion, imports.mapPos(left, 1), imports.mapPos(right, -1));
          return;
        }
        const anchor = (extras.length ? view.state.changes(extras).mapPos(left) : left) + view.state.toText(insert).length;
        view.dispatch({
          changes: [...extras, { from: left, to: right, insert }],
          selection: { anchor },
          annotations: pickedCompletion.of(completion),
          userEvent: "input.complete",
        });
      },
    };
    options.push(symbol || deprecated ? presentCompletion(option, { symbol, header: declaration, sources, deprecated }) : option);
  }
  // A filter key may differ from the displayed label; only reuse match
  // positions when a matching prefix represents the same text.
  return {
    from: start, options,
    getMatch: (option: Completion, matched?: readonly number[]) =>
      matched && (!option.displayLabel || option.displayLabel.startsWith(option.label)) ? [...matched] : [],
  };
}

export type LspDefinition = LspLocation | LspLocation[] | LspLocationLink[] | null;

/** Reject malformed protocol targets instead of navigating to invalid offsets.
 * File existence and UTF-16 boundaries are checked wherever source is loaded. */
function definitionTarget(raw: unknown): { uri: string; range: LspRange } | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const target = raw as Partial<LspLocation & LspLocationLink>;
  const uri = target.targetUri ?? target.uri;
  const range = target.targetSelectionRange ?? target.targetRange ?? target.range;
  if (typeof uri !== "string" || !range?.start || !range.end) return undefined;
  const { start, end } = range;
  if (![start.line, start.character, end.line, end.character].every(value =>
    Number.isSafeInteger(value) && value >= 0 && value < Number.MAX_SAFE_INTEGER)
    || end.line < start.line || (end.line === start.line && end.character < start.character)) return undefined;
  return { uri, range };
}

/** A single unambiguous definition pointing at an existing offset in this document. */
export function localDefinitionOffset(result: LspDefinition, uri: string, doc: Text): number | undefined {
  const target = definitionTarget(Array.isArray(result) ? (result.length === 1 ? result[0] : undefined) : result);
  return target?.uri === uri ? exactPositionOffset(doc, target.range.start) : undefined;
}

/** Normalize Location and LocationLink answers without inventing a target.
 * Keep declaration selection ranges, deduplicate identical destinations. */
export function definitionLocations(result: LspDefinition): LspLocation[] {
  const seen = new Set<string>();
  const locations: LspLocation[] = [];
  for (const raw of Array.isArray(result) ? result : [result]) {
    const target = definitionTarget(raw);
    if (!target) continue;
    const path = pathFromUri(target.uri);
    if (path === undefined) continue;
    const { line, character } = target.range.start;
    const key = JSON.stringify([path, line, character]);
    if (seen.has(key)) continue;
    seen.add(key);
    locations.push(target);
  }
  return locations;
}

export function toOpenRequest(result: LspDefinition): FileOpenRequest | undefined {
  const first = definitionLocations(result)[0];
  const path = first && pathFromUri(first.uri);
  return path && first ? { path, line: first.range.start.line + 1, column: first.range.start.character + 1 } : undefined;
}
