// Types for backfillDueTimesLogic.mjs, so the TypeScript tests can import it.

export type BackfillOptions = { keyPath: string | null; institution: string | null; live: boolean };
export type BackfillNote = "due-not-midnight" | "no-due-date" | "no-term-end" | "due-after-term";
export type BackfillPlan = {
  update: { dueDateTimestamp?: number; termEndAt?: number; submissionsCloseAt?: number } | null;
  notes: BackfillNote[];
};

export function isIsoDate(value: unknown): value is string;
export function jamaicaEndOfDayMs(iso: string): number;
export function defaultCloseDate(dueDate: string, termEndDate: string): string;
export function isOldDueMoment(dueDate: string, dueMs: number | null): boolean;
export function parseBackfillArgs(
  argv: string[],
):
  | { opts: BackfillOptions; help?: undefined; error?: undefined }
  | { help: true; opts?: undefined; error?: undefined }
  | { error: string; opts?: undefined; help?: undefined };
export function planAssignment(a: {
  dueDate: unknown;
  dueTime?: string | null;
  dueMs: number | null;
  termEndAtMs: number | null;
  closeAtMs: number | null;
  termEndDate: unknown;
}): BackfillPlan;
export function totalPlans(plans: BackfillPlan[]): {
  assignments: number;
  updated: number;
  dueMoved: number;
  notes: Partial<Record<BackfillNote, number>>;
};
