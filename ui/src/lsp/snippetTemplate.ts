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
    // Nested placeholders and marker escapes can be reparsed by
    // CodeMirror after substituting defaults; reject this unsafe subset.
    if (char === "\\" || char === "$" || char === "#" || char === "{" || char === "\r" || char === "\n") return undefined;
    fallback += char;
  }
  return undefined;
}

/** Protect only literal braces that CodeMirror could parse as a template
 * marker or unescape. Ordinary code block braces need no transformation. */
function literalTemplate(text: string): string {
  let result = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i], previous = text[i - 1];
    if ((char === "{" && (previous === "$" || previous === "#"))
      || ((char === "{" || char === "}") && previous === "\\")) result += "\\";
    result += char;
  }
  return result;
}

/** Numbered tab stops and simple defaults, including repeated stops. LSP's
 * $0 is the final field, while CodeMirror orders numeric fields ascending. */
export function snippetTemplate(text: string): string | undefined {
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
    if (typeof part === "string") return literalTemplate(part);
    const rank = ranks.get(part.stop);
    const fallback = defaults.get(part.stop);
    return "$" + "{" + rank + (fallback ? ":" + fallback : "") + "}";
  }).join("");
  // Multiple escaped braces near a tab stop are not reliably mapped by
  // CodeMirror's current field parser. Decline instead of selecting the
  // wrong substring. Ordinary Rust/Yog blocks have no escaped braces.
  if (template.split(/\r\n?|\n/).some(line =>
    (line.match(/\\[{}]/g)?.length ?? 0) > 1 && /\$\{\d+/.test(line))) return undefined;
  return template;
}
