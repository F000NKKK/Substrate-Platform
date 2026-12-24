import { StateEffect, StateField, type EditorState } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { hslToCss } from "../infra/color";
import type { EditorColorScheme } from "../infra/theme";
import type { LspMarkup } from "./convert";
import { getEditorView } from "../widgets/Editor/registry/editorRegistry";
import type { LanguageDefinition, LanguageHover } from "./languageIntelligence";

/** Roles are supplied by an analyzer; the editor only chooses their presentation. */
export type SymbolRole =
  | "type" | "type_parameter" | "enum" | "enum_variant" | "method" | "property"
  | "parameter" | "variable" | "constant" | "lifetime" | "label" | "decorator" | "macro" | "keyword";

export interface SymbolRange {
  from: number;
  to: number;
  kind: SymbolRole;
  deprecated?: boolean;
  definition?: { from: number; to: number };
  projectDefinition?: { path: string; line: number; column: number; line_text?: string };
  documentation?: string;
  signature?: string;
}

interface Symbols {
  /** Only ranges confirmed by the analyzer for the current snapshot. */
  ranges: readonly SymbolRange[];
  /** Visual-only survivors of an edit while fresh semantic tokens arrive. */
  paint: readonly SymbolRange[];
  marks: DecorationSet;
}
const emptySymbols: Symbols = { marks: Decoration.none, ranges: [], paint: [] };
const setMarks = StateEffect.define<Symbols>();
const invalidateMarks = StateEffect.define<void>();

function marksFor(ranges: readonly SymbolRange[]): DecorationSet {
  return Decoration.set(ranges.map(({ from, to, kind, deprecated, definition, projectDefinition }) =>
    Decoration.mark({ class: kindClass(kind, deprecated) + (definition || projectDefinition ? " cm-language-definition" : "") }).range(from, to)), true);
}

export const languageSymbols = StateField.define<Symbols>({
  create: () => emptySymbols,
  update: (previous, tr) => {
    for (const effect of tr.effects) if (effect.is(setMarks)) return effect.value;
    if (tr.docChanged) {
      const paint = previous.paint.flatMap(({from, to, kind, deprecated}) => {
        // Include boundary touches: appending to an identifier invalidates
        // that identifier even though all its original characters survive.
        if (tr.changes.touchesRange(from, to)) return [];
        return [{ from: tr.changes.mapPos(from, 1), to: tr.changes.mapPos(to, -1), kind, deprecated }];
      });
      return { ranges: [], paint, marks: marksFor(paint) };
    }
    if (tr.effects.some(effect => effect.is(invalidateMarks))) {
      const paint = previous.paint.map(({from,to,kind,deprecated}) => ({from,to,kind,deprecated}));
      return { ranges: [], paint, marks: marksFor(paint) };
    }
    return previous;
  },
  provide: (field) => EditorView.decorations.from(field, ({ marks }) => marks),
});

/** A project refresh invalidates metadata immediately, not unchanged paint. */
export function invalidateLanguageSymbols(view: EditorView) {
  view.dispatch({ effects: invalidateMarks.of(undefined) });
}

/** The single symbol the current analyzer actually resolved at a source position. */
export function resolvedSymbolAt(state: EditorState, position: number): { spelling: string; kind: SymbolRole; from: number; deprecated?: boolean } | undefined {
  const ranges = state.field(languageSymbols, false)?.ranges;
  const hit = ranges?.find(({ from, to, kind }) => kind !== "keyword" && from <= position && position < to);
  if (!hit) return undefined;
  return { spelling: state.doc.sliceString(hit.from, hit.to), kind: hit.kind, from: hit.from, ...(hit.deprecated ? { deprecated: true } : {}) };
}

export function kindClass(role: SymbolRole, deprecated = false): string {
  return "cm-language-symbol-" + role + (deprecated ? " cm-language-deprecated" : "");
}

export function completionKindClass(role: SymbolRole): string {
  return "sp-completion-kind-" + role;
}

export function completionSymbolIcon(role: SymbolRole): string {
  return role === "parameter" ? "variable" : role === "enum_variant" ? "enum" : role === "decorator" ? "class" : role;
}

/** Never paint ranges from a stale document or a previous tab. */
export function showLanguageSymbols(view: EditorView, text: string, ranges: readonly SymbolRange[]) {
  const doc = view.state.doc;
  if (text !== doc.toString()) return;
  const valid = ranges.filter(({ from, to }) =>
    Number.isSafeInteger(from) && Number.isSafeInteger(to) && 0 <= from && from < to && to <= doc.length);
  view.dispatch({ effects: setMarks.of({ marks: marksFor(valid), ranges: valid, paint: valid }) });
}

export function languageSymbolTheme(scheme: EditorColorScheme, overrides: Partial<Record<SymbolRole, string>> = {}) {
  const dark = scheme.background.l < 55;
  const warm = scheme.type.s > 25 && scheme.type.h >= 15 && scheme.type.h <= 80;
  const variable = dark ? "#9cdcfe" : "#005e91";
  const type = hslToCss(scheme.type);
  const callable = hslToCss(scheme.function);
  const colors: Record<SymbolRole, string> = {
    type, type_parameter: hslToCss(scheme.typeParameter),
    enum: dark ? (warm ? "#f0a7d8" : "#cfa8f0") : (warm ? "#892861" : "#753697"),
    enum_variant: dark ? (warm ? "#8ddbc4" : "#eebd78") : (warm ? "#156654" : "#8b4800"),
    method: callable, property: dark ? "#ffffff" : "#24292f",
    parameter: variable, variable, constant: dark ? "#f1e7d2" : "#5c4528", lifetime: callable, label: callable, decorator: type, macro: hslToCss(scheme.macro), keyword: hslToCss(scheme.keyword), ...overrides,
  };
  return EditorView.theme({
    ...Object.fromEntries(
      Object.entries(colors).map(([role, color]) => [`.${kindClass(role as SymbolRole)}, .${completionKindClass(role as SymbolRole)} > .cm-completionLabel, .${completionKindClass(role as SymbolRole)} > .cm-completionIcon`, { color }]),
    ),
    ".cm-completionIcon-macro:after": { content: "'!'" },
    ".cm-completionIcon-type_parameter:after": { content: "'T'" },
    ".cm-completionIcon-label:after": { content: "':'" },
    ".cm-completionIcon-lifetime:after": { content: "'ʹ'" },
  });
}

export function symbolDefinitionAt(view: EditorView, pos: number, keyboard = false): LanguageDefinition | undefined {
  const ranges = (view.state.field(languageSymbols,false)?.ranges??[]).filter((range) => range.definition || range.projectDefinition);
  const target = ranges.find(({ from, to }) => from <= pos && pos < to)
    ?? (keyboard ? ranges.find(({ to }) => to === pos) : undefined);
  if (!target?.projectDefinition) return target?.definition;
  const { path, line, column, line_text } = target.projectDefinition;
  const current = getEditorView(path)?.state.doc;
  const matches = !current || line_text === undefined
    || (line <= current.lines && current.line(line).text === line_text);
  return { open: matches ? { path, line, column } : { path } };
}

export function symbolDocumentationAt(view: EditorView, position: number) {
  const { ranges } = view.state.field(languageSymbols);
  const docs = ranges.filter((range) => range.documentation || range.signature);
  const own = docs.find(({ from, to }) => from <= position && position < to);
  if (own) return own;
  const reference = ranges.find(({ from, to, definition }) => definition && from <= position && position < to);
  if (!reference?.definition) return undefined;
  const { definition, from, to } = reference;
  const target = docs.find((doc) => doc.from === definition.from && doc.to === definition.to);
  return target ? {
    from, to,
    ...(target.documentation !== undefined ? { documentation: target.documentation } : {}),
    ...(target.signature !== undefined ? { signature: target.signature } : {}),
  } : undefined;
}

export function symbolHoverAt(view: EditorView, position: number): LanguageHover | undefined {
  const hit = symbolDocumentationAt(view, position);
  if (!hit) return undefined;
  const { from, to, signature, documentation } = hit;
  const destination = "projectDefinition" in hit ? hit.projectDefinition : undefined;
  const contents: LspMarkup[] = [];
  if (signature) contents.push({ language: "code", value: signature });
  if (documentation) contents.push({ kind: "markdown", value: documentation });
  const location = destination ? `${destination.path.split(/[\\/]/).at(-1)}:${destination.line}` : undefined;
  return { from, to, contents, location };
}
