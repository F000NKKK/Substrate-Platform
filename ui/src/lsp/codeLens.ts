import { StateEffect, StateField, type Text } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, type DecorationSet } from "@codemirror/view";
import { t } from "../infra/i18n/i18n";
import { validUtf16Boundary, type LspRange } from "./convert";
import { findReferences } from "./languageIntelligence";

export interface LspCodeLens {
  range: LspRange;
  command?: { title: string; command: string; arguments?: unknown[] };
  data?: unknown;
}

interface Lens {
  offset: number;
  title: string;
  count?: number;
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
      button.textContent = lens.count !== undefined ? t("References: {count}", { count: lens.count > 99 ? "99+" : lens.count }) : lens.title;
      button.title = button.textContent;
      button.addEventListener("mousedown", event => event.preventDefault());
      button.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        if (lens.count !== undefined) findReferences(view, lens.offset, false);
        else if (lens.command) this.execute(lens.command);
      });
      row.append(button);
    }
    return row;
  }
  ignoreEvent() { return true; }
}

const setLenses = StateEffect.define<DecorationSet>();

/** Block widgets affect only the declaration's line, not the editor's line height. */
export const codeLensRows = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    if (transaction.docChanged) value = Decoration.none;
    for (const effect of transaction.effects) if (effect.is(setLenses)) value = effect.value;
    return value;
  },
  provide: field => EditorView.decorations.from(field),
});

function validOffset(doc: Text, range: LspRange | undefined): number | undefined {
  const pos = range?.start;
  if (!pos || !Number.isSafeInteger(pos.line) || !Number.isSafeInteger(pos.character)
      || pos.line < 0 || pos.line >= doc.lines || pos.character < 0) return undefined;
  const line = doc.line(pos.line + 1);
  return validUtf16Boundary(line.text, pos.character) ? line.from + pos.character : undefined;
}

/** Standard LSP CodeLens results; arbitrary client-side commands are never
 * executed. Reference counts use a documented, language-neutral editor command. */
export function showCodeLenses(
  view: EditorView, items: readonly LspCodeLens[],
  serverCommands: readonly string[], execute: (command: NonNullable<LspCodeLens["command"]>) => void,
) {
  const doc = view.state.doc;
  const rows = new Map<number, Lens[]>();
  for (const item of items) {
    const offset = validOffset(doc, item?.range);
    const command = item.command;
    if (offset === undefined || !command || typeof command.title !== "string") continue;
    const count = command.command === "substrate.findReferences" ? command.arguments?.[0]
      : command.command === "editor.action.showReferences" && Array.isArray(command.arguments?.[2]) ? command.arguments[2].length
      : undefined;
    const reference = typeof count === "number" && Number.isSafeInteger(count) && count >= 0;
    if (!reference && !serverCommands.includes(command.command)) continue;
    const line = doc.lineAt(offset);
    const lenses = rows.get(line.from) ?? [];
    lenses.push({ offset, title: command.title, count: reference ? count : undefined, command: reference ? undefined : command });
    rows.set(line.from, lenses);
  }
  const ranges = [...rows].map(([from, lenses]) => {
    const prefix = doc.lineAt(from).text.match(/^\s*/)?.[0] ?? "";
    return Decoration.widget({
      widget: new LensRow(lenses, prefix.replace(/\t/g, "    ").length, execute),
      block: true, side: -1,
    }).range(from);
  });
  view.dispatch({ effects: setLenses.of(Decoration.set(ranges, true)) });
}

// Client command contract: substrate.findReferences arguments = [count],
// with the LSP CodeLens.range.start identifying the declaration. count excludes
// the declaration. The click re-queries textDocument/references to use the
// current project snapshot; other servers can use editor.action.showReferences
// with its standard location array, or their advertised executeCommand IDs.
