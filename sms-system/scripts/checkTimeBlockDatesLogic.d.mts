export interface CheckOpts {
  keyPath: string | null;
  project: string | null;
  apply: boolean;
  institutionId: string | null;
  maxReads: number;
  useYear: string[];
}
export interface DateRange {
  startDate: string;
  endDate: string;
}
export type Row = { id: string } & Record<string, unknown>;
export type DatedRow = Row & DateRange;
export interface BlockPairs<Y extends Row, T extends Row> {
  pairs: { year: Y; term: T }[];
  termless: Y[];
  shared: { year: Y; terms: T[] }[];
  outside: T[];
}
export type PairPlan =
  | { action: "none" }
  | { action: "write-year" | "write-term"; before: DateRange; next: DateRange }
  | { action: "needs-app"; next: DateRange; reason: string };
export type TermlessYearPlan =
  | { action: "keep"; usedBy: string[] }
  | { action: "delete"; dayCount: number };
export const DEFAULT_MAX_READS: number;
export const YEAR_USE_COLLECTIONS: string[];
export function parseCheckArgs(
  argv: string[],
): { opts: CheckOpts } | { help: true } | { error: string };
export function readGuard(count: number, maxReads: number): string | null;
export function pairBlocks<Y extends Row, T extends Row>(
  years: Y[],
  terms: T[],
): BlockPairs<Y, T>;
export function addDaysIso(iso: string, days: number): string;
export function removedRanges(old: DateRange, next: DateRange): DateRange[];
export function addsDays(old: DateRange, next: DateRange): boolean;
export function datesDiffer(block: {
  year: DateRange;
  term: DateRange;
}): boolean;
export function termStatusFor(
  startDate: string,
  endDate: string,
  todayISO: string,
): "completed" | "active" | "upcoming";
export function jamaicaTodayIso(now?: Date): string;
export function shortDate(iso: string): string;
export function shortRange(range: DateRange): string;
export function auditDetail(
  name: string,
  before: DateRange,
  next: DateRange,
): string;
export function pairPlan(args: {
  year: DateRange;
  term: DateRange;
  useYear?: boolean;
  registersOutside?: number;
  assignmentCount?: number;
}): PairPlan;
export function fixVerb(apply: boolean): "will" | "would";
export function termlessYearPlan(
  usedBy: string[],
  dayCount: number,
): TermlessYearPlan;
export function inBatches<T>(items: T[], size?: number): T[][];
