import type { Text } from "@codemirror/state";
import { validUtf16Boundary } from "./convert";
import type { SymbolRange, SymbolRole } from "./languageSymbols";

const tokenRoles = new Map<string, SymbolRole>([
  ["class", "type"], ["interface", "type"], ["struct", "type"], ["type", "type"], ["typeParameter", "type_parameter"],
  ["enum", "enum"], ["enumMember", "enum_variant"], ["function", "method"], ["method", "method"],
  ["property", "property"], ["parameter", "parameter"], ["variable", "variable"],
  ["constant", "constant"], ["const", "constant"], ["lifetime", "lifetime"], ["label", "label"], ["decorator", "decorator"], ["attribute", "decorator"], ["macro", "macro"], ["procMacro", "macro"], ["derive", "macro"], ["constParameter", "type_parameter"], ["keyword", "keyword"],
]);

/** Translate explicit server roles, including completion metadata, independently of legend order. */
export function semanticTokenRole(tokenType: unknown): SymbolRole | undefined {
  return typeof tokenType === "string" ? tokenRoles.get(tokenType) : undefined;
}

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
  legend?: { tokenTypes?: string[]; tokenModifiers?: string[] };
}

interface SemanticLegend {
  tokenTypes: readonly string[];
  tokenModifiers: readonly string[];
}

export function semanticLegend(capabilities: unknown): SemanticLegend | undefined {
  const provider = (capabilities as { semanticTokensProvider?: SemanticCapability } | null)?.semanticTokensProvider;
  if (!provider?.full || !Array.isArray(provider.legend?.tokenTypes)) return;
  return { tokenTypes: provider.legend.tokenTypes, tokenModifiers: Array.isArray(provider.legend.tokenModifiers) ? provider.legend.tokenModifiers : [] };
}
/** Decode the server's UTF-16 LSP relative semantic tokens; never infer a role from spelling. */
export function lspSemanticRanges(doc: Text, legend: SemanticLegend, data: readonly number[]) {
  const ranges: SymbolRange[] = [];
  if (data.length % 5 !== 0) return ranges;
  const deprecatedBit = legend.tokenModifiers.indexOf("deprecated");
  const deprecatedMask = deprecatedBit >= 0 && deprecatedBit < 31 ? 2 ** deprecatedBit : 0;
  let line = 0;
  let column = 0;
  for (let index = 0; index < data.length; index += 5) {
    const [deltaLine, deltaColumn, length, tokenType, modifiers] = data.slice(index, index + 5);
    if (![deltaLine, deltaColumn, length, tokenType, modifiers].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 0x7fffffff)) return [];
    line += deltaLine;
    column = deltaLine === 0 ? column + deltaColumn : deltaColumn;
    const kind = semanticTokenRole(legend.tokenTypes[tokenType]);
    if (line >= doc.lines) return [];
    const row = doc.line(line + 1);
    if (length <= 0 || !validUtf16Boundary(row.text, column) || !validUtf16Boundary(row.text, column + length)) return [];
    if (!kind) continue;
    const from = row.from + column;
    ranges.push({ from, to: from + length, kind, ...((modifiers & deprecatedMask) !== 0 ? { deprecated: true } : {}) });
  }
  return ranges;
}
