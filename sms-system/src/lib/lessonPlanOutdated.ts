// "Possibly outdated" lesson plans (LESSON_PLANS_FEATURE_SPEC.md section 6.2, O5), worked out in the browser; nothing is
// written when a plan becomes outdated. A plan is possibly outdated when its term or time block has ended (until an
// admin confirms it within the current school year), when it was written with an older school template (until it is
// saved again, or an admin confirms it after that template change), or when it has been neither updated nor confirmed
// for 12 months. Pure; dates are the app's 'YYYY-MM-DD' strings. Since session changes PR SC-D3
// (SESSION_CHANGES_SPEC.md section 7), a time block hasn't ended for a plan while its subject's sessions for one of its
// classes still run past the block's end: the latest subject end decides.

import type { SubjectEnd } from "./sessions";
import { DAYS_PAST_END } from "./sessions/plan";
import { addDaysIso } from "./isoDate";

export type OutdatedReason = "term-ended" | "old-template" | "not-updated";

export const OUTDATED_REASON_LABEL: Record<OutdatedReason, string> = {
  "term-ended": "its term has ended",
  "old-template": "written with an older template",
  "not-updated": "not updated for a year",
};

export type OutdatedTerm = {
  id: string;
  startDate?: string;
  endDate?: string;
  status?: string;
  academicYearId?: string;
};

/** A stored time: a Firestore Timestamp (anything with toMillis) or nothing. */
type When = { toMillis(): number } | null | undefined;

export type OutdatedFacts = {
  termId: string;
  subjectId?: string;
  classIds?: readonly string[];
  templateVersion?: number;
  updatedAt?: When;
  confirmedCurrentAt?: When;
};

const YEAR_MS = 365 * 86_400_000;

const isoOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * The first day of the current school year: the earliest start of the terms in the same academic year as the active
 * term (or, between terms, the latest one already started). A calendar without academic years (custom time blocks)
 * counts the last 12 months instead.
 */
export function schoolYearStart(
  terms: readonly OutdatedTerm[],
  today: string,
  now: number,
): string {
  const started = terms
    .filter((t) => t.startDate && t.startDate <= today)
    .sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? ""));
  const current = terms.find((t) => t.status === "active") ?? started[0];
  const year = current?.academicYearId;
  if (!year) return isoOf(now - YEAR_MS);
  const starts = terms
    .filter((t) => t.academicYearId === year && t.startDate)
    .map((t) => t.startDate as string)
    .sort();
  return starts[0] ?? isoOf(now - YEAR_MS);
}

export type OutdatedContext = {
  term: OutdatedTerm | undefined;
  templateVersion: number;
  /** When the template was last saved; a confirmation after it clears the older-template reason. */
  templateUpdatedAt: number;
  today: string;
  now: number;
  yearStart: string;
  /** The school's subject ends (custom mode); none in a standard calendar. */
  subjectEnds?: readonly SubjectEnd[];
};

/** Firestore's limit on the values of one `in` filter. */
const MAX_IN = 30;

/**
 * The terms whose subject ends can still be ahead: ended before today, at most DAYS_PAST_END days ago (no session may
 * fall later). Latest first, at most 30, the values one query may ask for; empty for most of the year.
 */
export function recentlyEndedTermIds(
  terms: readonly OutdatedTerm[],
  today: string,
): string[] {
  const from = addDaysIso(today, -DAYS_PAST_END);
  return terms
    .filter((t) => !!t.endDate && t.endDate < today && t.endDate >= from)
    .sort((a, b) => (b.endDate ?? "").localeCompare(a.endDate ?? ""))
    .slice(0, MAX_IN)
    .map((t) => t.id);
}

/** The latest subject end of the plan's term, subject and classes; null when none runs past the block. */
export function planSubjectEnd(
  plan: OutdatedFacts,
  ends: readonly SubjectEnd[] = [],
): string | null {
  let latest: string | null = null;
  for (const e of ends)
    if (
      e.termId === plan.termId &&
      e.subjectId === plan.subjectId &&
      (plan.classIds ?? []).includes(e.classId) &&
      (latest === null || e.endDate > latest)
    )
      latest = e.endDate;
  return latest;
}

/** Why this plan may be outdated; empty when it isn't. */
export function outdatedReasons(
  plan: OutdatedFacts,
  ctx: OutdatedContext,
): OutdatedReason[] {
  const reasons: OutdatedReason[] = [];
  const confirmed = plan.confirmedCurrentAt?.toMillis();
  const runsTo = planSubjectEnd(plan, ctx.subjectEnds);
  const ended =
    !!ctx.term &&
    (ctx.term.status === "completed" ||
      (!!ctx.term.endDate && ctx.term.endDate < ctx.today)) &&
    !(runsTo && runsTo >= ctx.today);
  const confirmedThisYear =
    confirmed !== undefined && isoOf(confirmed) >= ctx.yearStart;
  if (ended && !confirmedThisYear) reasons.push("term-ended");
  const confirmedSinceTemplate =
    confirmed !== undefined && confirmed >= ctx.templateUpdatedAt;
  if (
    (plan.templateVersion ?? 0) < ctx.templateVersion &&
    !confirmedSinceTemplate
  )
    reasons.push("old-template");
  const latest = Math.max(plan.updatedAt?.toMillis() ?? 0, confirmed ?? 0);
  if (latest < ctx.now - YEAR_MS) reasons.push("not-updated");
  return reasons;
}

/** "Outdated: its term has ended; written with an older template". */
export const outdatedText = (reasons: readonly OutdatedReason[]) =>
  `Outdated: ${reasons.map((r) => OUTDATED_REASON_LABEL[r]).join("; ")}`;

/**
 * The term or time block the outdated check opens on: the one that ended most recently, or, before any has ended, the
 * one running now (else the first listed). Undefined with no terms.
 */
export function defaultOutdatedTerm(
  terms: readonly OutdatedTerm[],
  today: string,
): string | undefined {
  const ended = terms
    .filter(
      (t) => t.status === "completed" || (!!t.endDate && t.endDate < today),
    )
    .sort((a, b) => (b.endDate ?? "").localeCompare(a.endDate ?? ""));
  return (ended[0] ?? terms.find((t) => t.status === "active") ?? terms[0])?.id;
}
