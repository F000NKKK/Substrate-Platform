import type { LspMarkup } from "./convert";
import type { LanguageSignature } from "./signatureHelp";

interface LspParameter {
  label: string | [number, number];
  documentation?: LspMarkup;
}

interface LspSignature {
  label: string;
  documentation?: LspMarkup;
  parameters?: LspParameter[];
  activeParameter?: number | null;
}

export interface LspSignatureHelp {
  signatures: LspSignature[];
  activeSignature?: number;
  activeParameter?: number | null;
}

function at<T>(array: readonly T[], index: number | undefined): T | undefined {
  return array[typeof index === "number" && Number.isInteger(index) && index >= 0 && index < array.length ? index : 0];
}

function rangeOf(label: string, marker: LspParameter["label"]): LanguageSignature["active"] {
  if (typeof marker === "string") {
    const start = label.indexOf(marker);
    // String labels cannot disambiguate duplicate substrings. Leave the
    // declaration colored, but only mark a caret argument with a known span.
    if (!marker || start < 0 || label.indexOf(marker, start + 1) >= 0) return;
    return { from: start, to: start + marker.length };
  }
  if (!Array.isArray(marker)) return;
  const [from, to] = marker;
  if (Number.isInteger(from) && Number.isInteger(to) && from >= 0 && from < to && to <= label.length) {
    return { from, to };
  }
}

/** LSP's parameter offsets are UTF-16 offsets into the signature label, not into the file. */
export function fromLspSignatureHelp(result: LspSignatureHelp | null): LanguageSignature | null {
  if (!Array.isArray(result?.signatures)) return null;
  const selected = at(result.signatures, result.activeSignature);
  if (!selected?.label) return null;
  const active = selected.activeParameter === undefined ? result.activeParameter : selected.activeParameter;
  const parameter = active === null ? undefined : at(selected.parameters ?? [], active);
  return {
    label: selected.label,
    active: parameter ? rangeOf(selected.label, parameter.label) : undefined,
    documentation: [parameter?.documentation, selected.documentation].filter((value): value is LspMarkup => value !== undefined),
  };
}
