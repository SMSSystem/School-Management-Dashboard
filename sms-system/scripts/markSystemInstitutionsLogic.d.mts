// Types for markSystemInstitutionsLogic.mjs, so the TypeScript tests can import it.

export const SYSTEM_INSTITUTION_IDS: string[];
export type MarkOpts = { keyPath: string | null; live: boolean };
export function parseMarkArgs(
  argv: string[],
): { opts: MarkOpts } | { help: true } | { error: string };
export type MarkPlan = { id: string; action: "mark" | "already" | "missing" };
export function planSystemMarks(
  ids: string[],
  records: Map<string, { system?: unknown }>,
): MarkPlan[];
