// Types for nonSchoolDaysReportLogic.mjs, so the TypeScript tests can import it.

export const ALLOWED_FIELDS: string[];

export type NonSchoolDaysSummary = {
  documents: number;
  publicHolidays: number;
  withKey: number;
  turnedOff: number;
  longestReason: number;
  fields: Record<string, number>;
  refused: { id: string; problems: string[] }[];
};

export function ruleProblems(d: Record<string, unknown>): string[];
export function summariseNonSchoolDays(
  rows: { id: string; data: Record<string, unknown> }[],
): NonSchoolDaysSummary;
