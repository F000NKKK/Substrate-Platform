/** The LSP hierarchy protocols share the same source item. The server's
 * opaque data travels unchanged through every lazy expansion. */
import type { LspPosition, LspRange } from "./convert";
import { pathFromUri, uriFromPath } from "./uri";

const methods = {
  callers: { prepare: "textDocument/prepareCallHierarchy", expand: "callHierarchy/incomingCalls", capability: "callHierarchyProvider" },
  callees: { prepare: "textDocument/prepareCallHierarchy", expand: "callHierarchy/outgoingCalls", capability: "callHierarchyProvider" },
  supertypes: { prepare: "textDocument/prepareTypeHierarchy", expand: "typeHierarchy/supertypes", capability: "typeHierarchyProvider" },
  subtypes: { prepare: "textDocument/prepareTypeHierarchy", expand: "typeHierarchy/subtypes", capability: "typeHierarchyProvider" },
} as const;

export type HierarchyDirection = keyof typeof methods;
/** Directions that share a single prepared hierarchy and server item. */
export function hierarchyDirections(direction: HierarchyDirection): readonly [HierarchyDirection, HierarchyDirection] {
  return direction === "callers" || direction === "callees" ? ["callers", "callees"] : ["supertypes", "subtypes"];
}

export type HierarchyRequest = (method: string, params: unknown) => Promise<unknown>;

export interface HierarchyItem {
  readonly name: string;
  readonly detail?: string;
  readonly kind: number;
  readonly deprecated: boolean;
  readonly path: string;
  readonly range: LspRange;
  readonly selectionRange: LspRange;
  readonly identity: string;
  readonly sourceIdentity: string;
  readonly wire: Readonly<Record<string, unknown>>;
}

export interface HierarchySite {
  readonly path: string;
  readonly range: LspRange;
}

export interface HierarchyNode {
  readonly id: string;
  readonly item: HierarchyItem;
  readonly sites: readonly HierarchySite[];
  readonly ancestors: readonly string[];
  readonly cycle: boolean;
}

export function hierarchySupported(capabilities: unknown, direction: HierarchyDirection): boolean {
  const options = (capabilities as Record<string, unknown> | null)?.[methods[direction].capability];
  return options === true || (!!options && typeof options === "object" && !Array.isArray(options));
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

function position(value: unknown): LspPosition | undefined {
  const point = record(value);
  const line = point?.line, character = point?.character;
  return coordinate(line) && coordinate(character) ? { line, character } : undefined;
}

// LSP's uinteger is a 31-bit unsigned value; adding one for the host is safe.
function coordinate(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0x7fffffff;
}

function compare(a: LspPosition, b: LspPosition): number {
  return a.line - b.line || a.character - b.character;
}

function range(value: unknown): LspRange | undefined {
  const item = record(value);
  const start = position(item?.start), end = position(item?.end);
  return start && end && compare(start, end) <= 0 ? { start, end } : undefined;
}

function contains(outer: LspRange, inner: LspRange): boolean {
  return compare(outer.start, inner.start) <= 0 && compare(inner.end, outer.end) <= 0;
}

/** Stable across property order, without interpreting the server's data. */
function opaqueIdentity(value: unknown): string | undefined {
  try {
    return JSON.stringify(value, (_key, item) => {
      const fields = record(item);
      return fields ? Object.fromEntries(Object.keys(fields).sort().map(key => [key, fields[key]])) : item;
    });
  } catch {
    return undefined;
  }
}

function item(value: unknown): HierarchyItem | undefined {
  const wire = record(value);
  if (!wire || typeof wire.name !== "string" || !wire.name.trim()
      || typeof wire.kind !== "number" || !Number.isSafeInteger(wire.kind) || wire.kind < 1
      || typeof wire.uri !== "string") return undefined;
  const path = pathFromUri(wire.uri);
  const extent = range(wire.range), selectionRange = range(wire.selectionRange);
  if (!path || path.includes("\0") || !extent || !selectionRange || !contains(extent, selectionRange)) return undefined;
  const data = Object.hasOwn(wire, "data") ? opaqueIdentity(wire.data) : "";
  if (data === undefined) return undefined;
  const sourceIdentity = JSON.stringify([uriFromPath(path), selectionRange]);
  const identity = JSON.stringify([sourceIdentity, wire.name, wire.kind, extent, data]);
  return {
    name: wire.name, kind: wire.kind, path, range: extent, selectionRange, identity, sourceIdentity,
    detail: typeof wire.detail === "string" ? wire.detail : undefined,
    deprecated: Array.isArray(wire.tags) && wire.tags.includes(1), wire,
  };
}

function rootNodes(response: unknown): HierarchyNode[] {
  const unique = new Map<string, HierarchyNode>();
  if (Array.isArray(response)) for (const raw of response) {
    const node = item(raw);
    if (node && !unique.has(node.identity)) {
      unique.set(node.identity, { id: node.identity, item: node, sites: [], ancestors: [], cycle: false });
    }
  }
  return [...unique.values()];
}

/** Prepare distinct roots; don't guess which overload/macro expansion the
 * user meant. The UI can render them as separate branches. */
export async function prepareHierarchy(request: HierarchyRequest, direction: HierarchyDirection,
  params: { textDocument: { uri: string }; position: LspPosition }, current: () => boolean): Promise<HierarchyNode[] | undefined> {
  if (!current()) return undefined;
  const response = await request(methods[direction].prepare, params);
  return current() ? rootNodes(response) : undefined;
}

function callSites(value: unknown, owner: HierarchyItem): HierarchySite[] {
  const result: HierarchySite[] = [];
  if (Array.isArray(value)) for (const raw of value) {
    const site = range(raw);
    if (site && contains(owner.range, site)) result.push({ path: owner.path, range: site });
  }
  return result;
}

function childNodes(parent: HierarchyNode, direction: HierarchyDirection, response: unknown): HierarchyNode[] {
  if (!Array.isArray(response)) return [];
  const ancestors = [...parent.ancestors, parent.item.sourceIdentity];
  const unique = new Map<string, { item: HierarchyItem; sites: Map<string, HierarchySite> }>();
  for (const raw of response) {
    const call = direction === "callers" || direction === "callees";
    const relation = call ? record(raw) : undefined;
    const target = item(call ? relation?.[direction === "callers" ? "from" : "to"] : raw);
    if (!target) continue;
    const entry = unique.get(target.identity) ?? { item: target, sites: new Map<string, HierarchySite>() };
    unique.set(target.identity, entry);
    if (call) {
      // Incoming call sites are in the returned caller; outgoing sites
      // belong to the item whose children we requested, not its callee.
      const owner = direction === "callers" ? target : parent.item;
      for (const site of callSites(relation?.fromRanges, owner)) {
        entry.sites.set(JSON.stringify(site), site);
      }
    }
  }
  return [...unique.values()].map(({ item, sites }) => ({
    // Length prefix avoids accidental path collisions without escaping an
    // ever-growing ancestor identity on each level.
    id: parent.id + "/" + item.identity.length + ":" + item.identity,
    item, sites: [...sites.values()], ancestors, cycle: ancestors.includes(item.sourceIdentity),
  }));
}

/** One expansion, not a recursive crawl. A stale query returns undefined
 * (distinct from a current, supported query with no children). */
export async function expandHierarchy(request: HierarchyRequest, direction: HierarchyDirection,
  parent: HierarchyNode, current: () => boolean): Promise<HierarchyNode[] | undefined> {
  if (!current()) return undefined;
  if (parent.cycle) return [];
  const response = await request(methods[direction].expand, { item: parent.item.wire });
  return current() ? childNodes(parent, direction, response) : undefined;
}

export function hierarchyLocation(node: HierarchyNode) {
  return { path: node.item.path, line: node.item.selectionRange.start.line + 1,
    column: node.item.selectionRange.start.character + 1 };
}

export function hierarchySiteLocation(site: HierarchySite) {
  return { path: site.path, line: site.range.start.line + 1, column: site.range.start.character + 1 };
}
