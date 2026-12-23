import { StateEffect, StateField, type ChangeDesc, type Text } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, type DecorationSet } from "@codemirror/view";
import { t } from "../infra/i18n/i18n";
import { validUtf16Boundary, type LspPosition, type LspRange } from "./convert";
import type { ClientAction } from "./lspHost";
import { pathFromUri, uriFromPath } from "./uri";
import { findReferences } from "./languageIntelligence";

export interface LspCodeLens {
  range: LspRange;
  command?: { title: string; command: string; arguments?: unknown[] };
  data?: unknown;
}

interface Lens {
  /** Anchor from the CodeLens range, distinct from a command's reference target. */
  anchor: number;
  offset: number;
  title: string;
  count?: number;
  pending?: boolean;
  /** Assigned only while a fresh list is awaiting resolutions. */
  pendingIndex?: number;
  command?: NonNullable<LspCodeLens["command"]>;
}

class LensRow extends WidgetType {
  constructor(readonly lenses: readonly Lens[], readonly indent: number, readonly execute: (command: NonNullable<LspCodeLens["command"]>) => void) { super(); }
  eq(other: LensRow) {
    return this.indent === other.indent && this.execute === other.execute
      && JSON.stringify(this.lenses) === JSON.stringify(other.lenses);
  }
  toDOM(view: EditorView) {
    const row = document.createElement("div");
    row.className = "cm-lsp-code-lens";
    // CodeMirror uses 6px left padding on normal code lines. The row
    // inherits the editor font so its ch units match source indentation.
    row.style.paddingInlineStart = `calc(6px + ${this.indent}ch)`;
    for (const lens of this.lenses) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cm-lsp-code-lens-link";
      button.textContent = lens.count !== undefined
        ? t("References: {count}", { count: lens.pending ? "…" : lens.count > 99 ? "99+" : lens.count })
        : lens.title;
      button.title = lens.pending ? t("Loading…") : button.textContent;
      button.disabled = !!lens.pending;
      if (lens.pending) button.setAttribute("aria-busy", "true");
      button.addEventListener("mousedown", event => event.preventDefault());
      button.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        // A refresh may have invalidated the row even before an old DOM
        // event executes. Never activate a visual-only survivor.
        if (lens.pending || !row.isConnected || !this.current(view)) return;
        if (lens.count !== undefined) findReferences(view, lens.offset, false);
        else if (lens.command) this.execute(lens.command);
      });
      row.append(button);
    }
    return row;
  }
  private current(view: EditorView) {
    const from = view.state.doc.lineAt(Math.min(this.lenses[0].anchor, view.state.doc.length)).from;
    let current = false;
    view.state.field(codeLensRows, false)?.between(from, from, (_from, _to, decoration) => {
      const widget = decoration.spec.widget;
      if (widget instanceof LensRow && this.eq(widget)) current = true;
    });
    return current;
  }
  ignoreEvent() { return true; }
}

const setLenses = StateEffect.define<DecorationSet>();
const pendingLenses = StateEffect.define<void>();

function rowDecorations(doc: Text, rows: ReadonlyMap<number, readonly Lens[]>, execute: LensRow["execute"]): DecorationSet {
  return Decoration.set([...rows].map(([from, lenses]) => {
    const prefix = doc.lineAt(from).text.match(/^\s*/)?.[0] ?? "";
    return Decoration.widget({
      widget: new LensRow(lenses, prefix.replace(/\t/g, "    ").length, execute),
      block: true, side: -1,
    }).range(from);
  }), true);
}

/** Retain the layout, not the authority of commands from an old revision. */
function pendingRows(doc: Text, previous: DecorationSet, changes?: ChangeDesc, oldDoc?: Text): DecorationSet {
  const rows = new Map<number, Lens[]>();
  let execute: LensRow["execute"] | undefined;
  for (let cursor = previous.iter(); cursor.value; cursor.next()) {
    const widget = cursor.value.spec.widget;
    if (!(widget instanceof LensRow)) continue;
    execute = widget.execute;
    for (const lens of widget.lenses) {
      const oldLine = oldDoc?.lineAt(lens.anchor);
      // A deliberately removed declaration line has no remaining slot.
      // Partial edits, including replacing an identifier, keep the row.
      if (changes && oldLine?.length && changes.mapPos(oldLine.from, -1) === changes.mapPos(oldLine.to, 1)) continue;
      const anchor = changes?.mapPos(lens.anchor, 1) ?? lens.anchor;
      const offset = changes?.mapPos(lens.offset, 1) ?? lens.offset;
      const lineStart = doc.lineAt(anchor).from;
      const row = rows.get(lineStart) ?? [];
      row.push({ ...lens, anchor, offset, pending: true, pendingIndex: undefined, command: undefined });
      rows.set(lineStart, row);
    }
  }
  return execute ? rowDecorations(doc, rows, execute) : Decoration.none;
}

/** Block widgets affect only the declaration's line, not the editor's line height. */
export const codeLensRows = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    if (transaction.docChanged) value = pendingRows(transaction.newDoc, value, transaction.changes, transaction.startState.doc);
    for (const effect of transaction.effects) {
      if (effect.is(setLenses)) value = effect.value;
      else if (effect.is(pendingLenses)) value = pendingRows(transaction.newDoc, value);
    }
    return value;
  },
  provide: field => EditorView.decorations.from(field),
});

/** A same-document server or sibling refresh also invalidates commands. */
export function invalidateCodeLenses(view: EditorView) {
  const previous = view.state.field(codeLensRows, false);
  if (!previous?.size) return;
  for (let cursor = previous.iter(); cursor.value; cursor.next()) {
    const widget = cursor.value.spec.widget;
    if (widget instanceof LensRow && widget.lenses.some(lens => !lens.pending || lens.pendingIndex !== undefined)) {
      view.dispatch({ effects: pendingLenses.of(undefined) });
      return;
    }
  }
}

function validOffset(doc: Text, range: LspRange | undefined): number | undefined {
  const pos = range?.start;
  if (!pos || !Number.isSafeInteger(pos.line) || !Number.isSafeInteger(pos.character)
      || pos.line < 0 || pos.line >= doc.lines || pos.character < 0) return undefined;
  const line = doc.line(pos.line + 1);
  return validUtf16Boundary(line.text, pos.character) ? line.from + pos.character : undefined;
}

function isReferenceClientCommand(name: string, commands: Readonly<Record<string, ClientAction>>): boolean {
  return name === "substrate.findReferences" || name === "editor.action.showReferences"
    || (Object.hasOwn(commands, name) && commands[name] === "showReferences");
}

function isLocation(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const location = value as { uri?: unknown; range?: Partial<LspRange> };
  const position = (pos: LspPosition | undefined) => !!pos
    && Number.isSafeInteger(pos.line) && pos.line >= 0
    && Number.isSafeInteger(pos.character) && pos.character >= 0;
  return typeof location.uri === "string" && location.uri.length > 0
    && position(location.range?.start) && position(location.range?.end);
}

/** Resolve only a recognized editor action; server-supplied command names
 * and arguments never become arbitrary JavaScript. */
function referenceTarget(
  doc: Text, offset: number, command: NonNullable<LspCodeLens["command"]>,
  clientCommands: Readonly<Record<string, ClientAction>>, documentUri: string,
): { offset: number; count: number } | undefined {
  if (command.command === "substrate.findReferences") {
    const count = command.arguments?.[0];
    return typeof count === "number" && Number.isSafeInteger(count) && count >= 0 ? { offset, count } : undefined;
  }
  if (!isReferenceClientCommand(command.command, clientCommands)) return undefined;
  const [uri, position, locations] = command.arguments ?? [];
  if (typeof uri !== "string" || !Array.isArray(locations) || !locations.every(isLocation)
      || !position || typeof position !== "object") return undefined;
  const path = pathFromUri(uri);
  if (path === undefined || uriFromPath(path) !== documentUri) return undefined;
  const at = position as LspPosition;
  const target = validOffset(doc, { start: at, end: at });
  return target === undefined ? undefined : { offset: target, count: locations.length };
}

/** Standard LSP CodeLens results; arbitrary client-side commands are never
 * executed. Reference counts use a documented, language-neutral editor command. */
export function showCodeLenses(
  view: EditorView, items: readonly LspCodeLens[],
  serverCommands: readonly string[], clientCommands: Readonly<Record<string, ClientAction>>, documentUri: string,
  execute: (command: NonNullable<LspCodeLens["command"]>) => void,
  settled: ReadonlySet<number>,
) {
  const doc = view.state.doc;
  const rows = new Map<number, Lens[]>();
  // An unresolved fresh lens has no title yet. Keep only a matching pending
  // slot on its declaration line until resolve completes. No stale command is
  // executable and a fresh list with no corresponding lens removes the row.
  const pending = new Map<number, Lens[]>();
  for (let cursor = view.state.field(codeLensRows).iter(); cursor.value; cursor.next()) {
    const widget = cursor.value.spec.widget;
    if (!(widget instanceof LensRow)) continue;
    const slots = widget.lenses.filter(lens => lens.pending);
    if (slots.length) pending.set(cursor.from, slots);
  }
  for (const [index, item] of items.entries()) {
    const offset = validOffset(doc, item?.range);
    const command = item?.command;
    if (offset === undefined) continue;
    const line = doc.lineAt(offset);
    const lenses = rows.get(line.from) ?? [];
    const slots = pending.get(line.from);
    // Prefer the mapped anchor; edits inside the identifier may have moved
    // it within the same line. At most one old slot follows each new item.
    let match = slots?.findIndex(lens => lens.pendingIndex === index) ?? -1;
    if (match < 0) match = slots?.findIndex(lens => lens.pendingIndex === undefined && lens.anchor === offset) ?? -1;
    if (match < 0 && !command) match = slots?.findIndex(lens => lens.pendingIndex === undefined) ?? -1;
    const survivor = match < 0 ? undefined : slots?.splice(match, 1)[0];
    if (!command) {
      if (survivor && !settled.has(index)) {
        lenses.push({ ...survivor, anchor: offset, pending: true, pendingIndex: index });
        rows.set(line.from, lenses);
      }
      continue;
    }
    if (typeof command.title !== "string") continue;
    const reference = referenceTarget(doc, offset, command, clientCommands, documentUri);
    if (!reference && (isReferenceClientCommand(command.command, clientCommands)
        || !serverCommands.includes(command.command))) continue;
    lenses.push({ anchor: offset, offset: reference?.offset ?? offset, title: command.title, count: reference?.count, command: reference ? undefined : command });
    rows.set(line.from, lenses);
  }
  view.dispatch({ effects: setLenses.of(rowDecorations(doc, rows, execute)) });
}

// Client command contract: substrate.findReferences arguments = [count],
// with the LSP CodeLens.range.start identifying the declaration. count excludes
// the declaration. The click re-queries textDocument/references to use the
// current project snapshot; other servers can use editor.action.showReferences
// with its standard location array, a configured alias for showReferences,
// or their advertised executeCommand IDs.
