import { validUtf16Boundary, type LspLocation, type LspRange } from "./convert";
import { pathFromUri } from "./uri";
import type { ReferenceHit } from "../search/findStore";

function validRange(range: LspRange): boolean {
  const { start, end } = range;
  return [start.line, start.character, end.line, end.character].every(n => Number.isSafeInteger(n) && n >= 0)
    && (end.line > start.line || (end.line === start.line && end.character >= start.character));
}

/** The server is the sole source of reference identity; source text is only a
 * preview. Missing or inaccessible files still have a navigable location. */
export async function referenceHits(
  locations: readonly LspLocation[], read: (path: string) => Promise<string | undefined>, signal?: AbortSignal,
): Promise<ReferenceHit[]> {
  const files = new Map<string, Promise<string[] | undefined>>();
  const pending: (() => void)[] = [];
  let active = 0;
  let next = 0;
  const pump = () => {
    while (active < 8 && next < pending.length) {
      active++;
      pending[next++]();
    }
  };
  const readLines = (path: string) => new Promise<string[] | undefined>(resolve => {
    pending.push(() => {
      void Promise.resolve().then(() => signal?.aborted ? undefined : read(path)).then(text => resolve(text?.split(/\r?\n/)), () => resolve(undefined))
        .finally(() => { active--; pump(); });
    });
    pump();
  });
  const unique = new Set<string>();
  const result = await Promise.all(locations.flatMap(item => {
    if (!item || typeof item.uri !== "string" || !item.range?.start || !item.range?.end || !validRange(item.range)) return [];
    const path = pathFromUri(item.uri);
    if (!path) return [];
    const { start, end } = item.range;
    const key = JSON.stringify([path, start.line, start.character, end.line, end.character]);
    if (unique.has(key)) return [];
    unique.add(key);
    let lines = files.get(path);
    if (!lines) {
      lines = readLines(path);
      files.set(path, lines);
    }
    return [lines.then(rows => {
      const text = rows?.[start.line] ?? "";
      const ranges: [number,number][] = start.line === end.line
        && validUtf16Boundary(text, start.character) && validUtf16Boundary(text, end.character)
        && end.character > start.character ? [[start.character,end.character]] : [];
      return { path, line: start.line+1, column: start.character+1, text, ranges };
    })];
  }));
  return result;
}
