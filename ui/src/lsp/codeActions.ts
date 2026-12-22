import type { Text } from "@codemirror/state";
import { exactPositionOffset, type LspDiagnostic } from "./convert";
import { t } from "../infra/i18n";

export interface LanguageCodeAction {
  readonly title: string;
  readonly kind?: string;
  readonly preferred?: boolean;
  apply(): Promise<void>;
}

export interface LspCodeAction {
  title: string;
  kind?: string;
  isPreferred?: boolean;
  edit?: unknown;
  data?: unknown;
}

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Only unambiguous text edits enter the reviewed WorkspaceEdit path.
 * Never run arbitrary server commands from a returned action. */
export function codeActionCandidates(value: unknown, canResolve: boolean): LspCodeAction[] {
  if (!Array.isArray(value)) return [];
  const rows = value.flatMap((raw): LspCodeAction[] => {
    if (!object(raw) || typeof raw.title !== "string" || !raw.title.trim()
      || (raw.kind !== undefined && typeof raw.kind !== "string")
      || raw.disabled !== undefined || raw.command !== undefined
      || (!object(raw.edit) && !(canResolve && raw.data !== undefined))) return [];
    return [raw as unknown as LspCodeAction];
  });
  const counts = new Map<string, number>();
  for (const action of rows) counts.set(actionIdentity(action), (counts.get(actionIdentity(action)) ?? 0) + 1);
  return rows.filter(action => counts.get(actionIdentity(action)) === 1);
}

export function actionIdentity(action: Pick<LspCodeAction, "title" | "kind">): string {
  return JSON.stringify([action.title, action.kind ?? null]);
}

export async function resolvedActionEdit(action: LspCodeAction, resolve: (action: LspCodeAction) => Promise<unknown>): Promise<unknown> {
  if (object(action.edit)) return action.edit;
  const reply = codeActionCandidates([await resolve(action)], false)[0];
  if (!reply || actionIdentity(reply) !== actionIdentity(action) || !object(reply.edit))
    throw new Error(t("Code action did not return an applicable text edit."));
  return reply.edit;
}

/** Preserve the original diagnostic JSON, including opaque data and numeric codes. */
export function actionDiagnostics(doc: Text, diagnostics: readonly LspDiagnostic[], from: number, to: number): readonly LspDiagnostic[] {
  return diagnostics.filter(item => {
    const start = exactPositionOffset(doc, item.range?.start);
    const end = exactPositionOffset(doc, item.range?.end);
    return start !== undefined && end !== undefined && start <= end && start <= to && end >= from;
  });
}
