import type { Text } from "@codemirror/state";
import type { SymbolRange, SymbolRole } from "./languageSymbols";

const tokenRoles = new Map<string, SymbolRole>([
  ["class", "type"], ["interface", "type"], ["struct", "type"], ["type", "type"], ["typeParameter", "type"],
  ["enum", "enum"], ["enumMember", "enum_variant"], ["function", "method"], ["method", "method"],
  ["property", "property"], ["parameter", "parameter"], ["variable", "variable"],
  ["constant", "constant"], ["const", "constant"], ["lifetime", "lifetime"], ["decorator", "decorator"], ["attribute", "decorator"], ["macro", "macro"],
]);

/** Standard initialize client capability, derived directly from the
 * renderer's supported roles. This is not the server's legend. */
export function semanticTokenClientCapability() {
  return {
    dynamicRegistration: false,
    requests: { full: true },
    tokenTypes: [...tokenRoles.keys()],
    tokenModifiers: ["declaration", "definition", "readonly", "static", "deprecated"],
    formats: ["relative"],
    overlappingTokenSupport: false,
    multilineTokenSupport: false,
  };
}

interface SemanticCapability {
  full?: boolean | { delta?: boolean };
  legend?: { tokenTypes?: string[] };
}

export function semanticLegend(capabilities: unknown): readonly string[] | undefined {
  const provider = (capabilities as { semanticTokensProvider?: SemanticCapability } | null)?.semanticTokensProvider;
  return provider?.full && Array.isArray(provider.legend?.tokenTypes) ? provider.legend.tokenTypes : undefined;
}

/** Decode the server's UTF-16 LSP relative semantic tokens; never infer a role from spelling. */
export function lspSemanticRanges(doc: Text, legend: readonly string[], data: readonly number[]) {
  const ranges: SymbolRange[] = [];
  if (data.length % 5 !== 0) return ranges;
  let line = 0;
  let column = 0;
  for (let index = 0; index < data.length; index += 5) {
    const [deltaLine, deltaColumn, length, tokenType] = data.slice(index, index + 4);
    if (![deltaLine, deltaColumn, length, tokenType].every((n) => Number.isSafeInteger(n) && n >= 0)) return [];
    line += deltaLine;
    column = deltaLine === 0 ? column + deltaColumn : deltaColumn;
    const kind = tokenRoles.get(legend[tokenType]);
    if (line >= doc.lines) return [];
    const row = doc.line(line + 1);
    if (length <= 0 || column + length > row.length) return [];
    if (!kind) continue;
    const from = row.from + column;
    ranges.push({ from, to: from + length, kind });
  }
  return ranges;
}
