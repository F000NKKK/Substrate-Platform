import type { LanguageIntelligenceProvider } from "./languageIntelligence";
import { presentCompletion } from "./completionPresentation";
import { completionSymbolIcon, type SymbolRange, type SymbolRole } from "./languageSymbols";

/** UTF-8 byte ranges for providers that use byte offsets. */

export interface ProjectDefinition {
  path: string;
  line: number;
  column: number;
  line_text: string;
}

export interface ByteSemanticToken {
  start: number;
  end: number;
  kind: SymbolRole;
  definition?: { start: number; end: number } | null;
  project_definition?: ProjectDefinition | null;
  documentation?: string | null;
  signature?: string | null;
}

function isProjectDefinition(target: ProjectDefinition | null | undefined): target is ProjectDefinition {
  return !!target && typeof target.path === "string" && target.path.length > 0
    && Number.isSafeInteger(target.line) && target.line >= 1
    && Number.isSafeInteger(target.column) && target.column >= 1
    && typeof target.line_text === "string" && target.column <= target.line_text.length;
}

/** Convert only requested byte boundaries. Interior bytes have no editor position. */
export function utf16Offsets(text: string, endpoints: ReadonlySet<number>) {
  const offsets = new Map<number, number>();
  let bytes = 0;
  let units = 0;
  if (endpoints.has(0)) offsets.set(0, 0);
  for (const character of text) {
    const point = character.codePointAt(0) ?? 0;
    bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
    units += character.length;
    if (endpoints.has(bytes)) offsets.set(bytes, units);
    if (offsets.size === endpoints.size) break;
  }
  return offsets;
}

/** Serve positions are UTF-8; CodeMirror positions are UTF-16. */
export function utf8SymbolRanges(text: string, tokens: readonly ByteSemanticToken[]): SymbolRange[] {
  const endpoints = new Set(tokens.flatMap(({ start, end, definition }) =>
    definition ? [start, end, definition.start, definition.end] : [start, end]));
  const offsets = utf16Offsets(text, endpoints);
  return tokens.flatMap(({ start, end, kind, definition, project_definition, documentation, signature }) => {
    const from = offsets.get(start);
    const to = offsets.get(end);
    if (from === undefined || to === undefined || from >= to) return [];
    const startOfDefinition = definition && offsets.get(definition.start);
    const endOfDefinition = definition && offsets.get(definition.end);
    return [{
      from, to, kind,
      ...(typeof documentation === "string" && documentation ? { documentation } : {}),
      ...(typeof signature === "string" && signature ? { signature } : {}),
      ...(isProjectDefinition(project_definition) ? { projectDefinition: project_definition } : {}),
      ...(typeof startOfDefinition === "number" && typeof endOfDefinition === "number" && startOfDefinition < endOfDefinition
        ? { definition: { from: startOfDefinition, to: endOfDefinition } }
        : {}),
    }];
  });
}

export interface ByteCompletion {
  start: number;
  end: number;
  names: { spelling: string; kind: SymbolRole }[];
}

const encoder = new TextEncoder();

/** Wire adapter for byte-offset analyzers. The analyzer owns both replacement bounds and choices. */
export function utf8LanguageProvider(
  complete: (text: string, byteOffset: number, signal: AbortSignal) => Promise<ByteCompletion | null>,
  triggers: readonly string[] = ["."],
): LanguageIntelligenceProvider {
  return {
    triggers,
    async complete({ text, offset, signal }) {
      const result = await complete(text, encoder.encode(text.slice(0, offset)).length, signal);
      if (!result?.names?.length) return null;
      const offsets = utf16Offsets(text, new Set([result.start, result.end]));
      const from = offsets.get(result.start);
      const to = offsets.get(result.end);
      if (from === undefined || to === undefined) return null;
      return {
        from, to, filter: false,
        options: result.names.map(({ spelling, kind }) => presentCompletion({ label: spelling, type: completionSymbolIcon(kind) }, { symbol: { spelling, kind } })),
      };
    },
  };
}
