// LSP snippets and CodeMirror templates use different tab-stop ordering and
// escaping rules. Translate the safe common subset, rather than inserting
// an unsupported variable, choice or transform as literal source.

interface TabStop { stop: number; fallback?: string }
type Part = string | TabStop;

function escaped(text: string, index: number): string | undefined {
  const next = text[index + 1];
  return next === "$" || next === "}" || next === "\\" ? next : undefined;
}

function readStop(text: string, at: number): { part: TabStop; end: number } | undefined {
  const braced = text[at + 1] === "{";
  const start = at + (braced ? 2 : 1);
  const digits = /^\d+/.exec(text.slice(start))?.[0];
  if (!digits) return undefined;
  const stop = Number(digits);
  if (!Number.isSafeInteger(stop)) return undefined;
  let end = start + digits.length;
  if (!braced) return { part: { stop }, end };
  if (text[end] === "}") return { part: { stop }, end: end + 1 };
  if (text[end] !== ":") return undefined;
  let fallback = "";
  for (end++; end < text.length; end++) {
    const char = text[end];
    if (char === "}") return { part: { stop, fallback }, end: end + 1 };
    if (char === "\\") {
      const next = escaped(text, end);
      if (next === undefined) return undefined;
      fallback += next;
      end++;
      continue;
    }
    // A nested placeholder requires a separate field tree.
    if (char === "$" || char === "\r" || char === "\n") return undefined;
    fallback += char;
  }
  return undefined;
}

export interface SnippetTemplate {
  template: string;
  restore: (text: string) => string;
}

/** CodeMirror computes field positions from its own template grammar.
 * Protect literal metacharacters using same-width characters absent from
 * both the source and snippet. Restore only inserted text before dispatch:
 * field selections and effects keep their exact UTF-16 offsets. */
function protectedCharacters(text: string, document: string) {
  const values = ["\\", "$", "#", "{", "}"];
  const used = new Set(text + document);
  const encode = new Map<string, string>();
  const decode = new Map<string, string>();
  let point = 0xe000;
  for (const value of values) {
    while (point <= 0xf8ff && used.has(String.fromCharCode(point))) point++;
    if (point > 0xf8ff) return undefined;
    const token = String.fromCharCode(point++);
    encode.set(value, token);
    decode.set(token, value);
  }
  return {
    protect: (value: string) => value.replace(/[\\$#{}]/g, char => encode.get(char)!),
    restore: (value: string) => Array.from(value, char => decode.get(char) ?? char).join(""),
  };
}

/** Numbered tab stops and simple defaults, including repeated stops. LSP's
 * $0 is the final field, while CodeMirror orders numeric fields ascending. */
export function snippetTemplate(text: string, document = ""): SnippetTemplate | undefined {
  const protection = protectedCharacters(text, document);
  if (!protection) return undefined;
  const parts: Part[] = [];
  const defaults = new Map<number, string>();
  const stops = new Set<number>();
  let literal = "";
  for (let i = 0; i < text.length;) {
    const char = text[i];
    if (char === "\\") {
      const next = escaped(text, i);
      if (next === undefined) return undefined;
      literal += next;
      i += 2;
    } else if (char === "$") {
      const parsed = readStop(text, i);
      if (!parsed) return undefined;
      if (literal) parts.push(literal);
      literal = "";
      const { part, end } = parsed;
      const { stop, fallback } = part;
      if (fallback !== undefined) {
        const previous = defaults.get(stop);
        if (previous !== undefined && previous !== fallback) return undefined;
        defaults.set(stop, fallback);
      }
      stops.add(stop);
      parts.push(part);
      i = end;
    } else {
      literal += char;
      i++;
    }
  }
  if (literal) parts.push(literal);
  if (!stops.has(0)) {
    // LSP supplies an implicit final stop when the template omits $0.
    stops.add(0);
    parts.push({ stop: 0 });
  }
  const ordered = [...stops].filter(stop => stop !== 0).sort((a, b) => a - b);
  if (stops.has(0)) ordered.push(0);
  const ranks = new Map(ordered.map((stop, index) => [stop, index + 1]));
  const template = parts.map(part => {
    if (typeof part === "string") return protection.protect(part);
    const rank = ranks.get(part.stop);
    const fallback = defaults.get(part.stop);
    return "$" + "{" + rank + (fallback ? ":" + protection.protect(fallback) : "") + "}";
  }).join("");
  return { template, restore: protection.restore };
}
