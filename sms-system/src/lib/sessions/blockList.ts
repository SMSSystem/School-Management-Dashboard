import { shortDate } from "@/lib/blockDates";
import type { SessionChange } from "./types";
import { sessionWindowOpen } from "./plan";

// The session changes Home's TBD banner and the Academic Calendar's Session changes list show
// (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, SC5 and section 7, PR SC-D2). No Firebase import.

/** A change as read, with who made it (the docs carry the name; the engine's type leaves it out). */
export type ListedChange = SessionChange & { createdByName?: string };

type SubjectRef = {
  id: string;
  name: string;
  classScope?: "institution" | "class";
  classIds?: string[];
};
type ClassRef = { id: string; name: string; termId?: string };

/** Why a change no longer applies, so the block's list may delete it (the rules' clean-up), or null. */
export type LeftoverReason =
  | "subject-gone"
  | "class-gone"
  | "class-unlinked"
  | "class-moved";

export const LEFTOVER_TEXT: Record<LeftoverReason, string> = {
  "subject-gone": "Its subject was deleted.",
  "class-gone": "Its class was deleted.",
  "class-unlinked": "Its class was taken off the subject.",
  "class-moved": "Its class moved to another term.",
};

/**
 * A change whose subject or class is gone, whose class was taken off a class-scoped subject, or whose class has moved
 * to another term: every page skips it, and the rules let it be deleted (section 5.3). A subject without its class
 * fields counts as covering every class, as the rules treat it.
 */
export function leftoverReason(
  change: SessionChange,
  subjects: readonly SubjectRef[],
  classes: readonly ClassRef[],
): LeftoverReason | null {
  const subject = subjects.find((s) => s.id === change.subjectId);
  if (!subject) return "subject-gone";
  const cls = classes.find((c) => c.id === change.classId);
  if (!cls) return "class-gone";
  if (
    subject.classScope === "class" &&
    !(subject.classIds ?? [change.classId]).includes(change.classId)
  )
    return "class-unlinked";
  if (cls.termId !== change.termId) return "class-moved";
  return null;
}

export const isTbd = (c: SessionChange) =>
  c.kind === "postponed" && c.newDate === null;

/** The date a change is listed by: its original date, or an added session's date. */
const listDate = (c: SessionChange) => c.originalDate ?? c.newDate ?? "";

/** TBD first, then by date, then subject and class ids, so the order is stable. */
export function listOrder<T extends SessionChange>(changes: readonly T[]): T[] {
  return [...changes].sort(
    (a, b) =>
      Number(isTbd(b)) - Number(isTbd(a)) ||
      listDate(a).localeCompare(listDate(b)) ||
      a.subjectId.localeCompare(b.subjectId) ||
      a.classId.localeCompare(b.classId),
  );
}

/** What happened to the session, in plain words (SC3, SC16): "Postponed · moved to 12 Jan 2027", "Added on …". */
export function changeText(c: SessionChange): string {
  if (c.kind === "added") return `Added on ${shortDate(c.newDate ?? "")}`;
  const from = shortDate(c.originalDate ?? "");
  if (c.kind === "cancelled") return `${from}: Cancelled`;
  return c.newDate
    ? `${from}: Postponed · moved to ${shortDate(c.newDate)}`
    : `${from}: Postponed · new date TBD`;
}

/** The register dates a list row's "saved after" check reads: a postponed or cancelled change's original date. */
export function savedCheckDate(c: SessionChange): string | null {
  return c.kind === "added" ? null : (c.originalDate ?? null);
}

/**
 * The TBD sessions Home's banner lists for this person: all for an admin, the subjects given for a teacher, and only
 * in the terms the Subject Register can open now (`openTermIds`: the active term, or the active blocks' terms), so
 * every link leads to the session's TBD panel. Between terms the banner shows nothing.
 */
export function bannerChanges(
  changes: readonly SessionChange[],
  subjects: readonly SubjectRef[],
  classes: readonly ClassRef[],
  openTermIds: readonly string[],
): SessionChange[] {
  return listOrder(
    changes.filter(
      (c) =>
        isTbd(c) &&
        openTermIds.includes(c.termId) &&
        leftoverReason(c, subjects, classes) === null,
    ),
  );
}

/**
 * The terms Home's banner may list: the active term, or the active blocks' terms while a postponed session can still
 * be given a date (up to the latest session date: a block's end plus DAYS_PAST_END). Blocks stay active after their
 * end until "Finish a time block" (BACKLOG.md) is built, so their dates decide.
 */
export function bannerTermIds(
  activeTerm: { id: string; endDate: string } | null,
  activeBlocks: readonly { term: { id: string; endDate: string } }[],
  today: string,
  calendarMode: string | undefined,
): string[] {
  const open = (t: { endDate: string }) =>
    sessionWindowOpen(t.endDate, calendarMode, today);
  if (activeTerm) return open(activeTerm) ? [activeTerm.id] : [];
  return activeBlocks.filter((b) => open(b.term)).map((b) => b.term.id);
}

/** "Maths · 1A · postponed from 5 Oct 2026", one banner link. */
export function bannerRowText(
  c: SessionChange,
  subjects: readonly SubjectRef[],
  classes: readonly ClassRef[],
): string {
  const subject =
    subjects.find((s) => s.id === c.subjectId)?.name ?? "A subject";
  const cls = classes.find((k) => k.id === c.classId)?.name ?? "a class";
  return `${subject} · ${cls} · postponed from ${shortDate(c.originalDate ?? "")}`;
}

/** "3 sessions are waiting for a new date" (SC5). */
export function bannerHeading(count: number): string {
  return count === 1
    ? "1 session is waiting for a new date"
    : `${count} sessions are waiting for a new date`;
}
