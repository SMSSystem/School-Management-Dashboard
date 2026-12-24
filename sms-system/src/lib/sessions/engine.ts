import { addDaysIso } from "@/lib/isoDate";
import { indexNonSchoolDays, type NonSchoolRange } from "@/lib/nonSchoolDays";
import type { SubjectDocument } from "@/types/institution";
import { isPatternDate, isSubjectSessionDay } from "./pattern";
import type { SessionCalendar, SessionChange, SessionDate } from "./types";

// The session engine (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 4). A session is one meeting of one
// subject with one class on one date (every slot of that subject and class that day). The dates come from the
// subject's pattern inside the term's dates, minus days off; session changes then take dates away (postponed,
// cancelled) and add them (moved to, added). No Firebase import, so node tests and the offline code can use it.

type EngineSubject = Pick<
  SubjectDocument,
  "frequency" | "sessionDayOfWeek" | "customFrequencyDays" | "fortnightlyOffset"
> & { id: string };

const KINDS: ReadonlySet<string> = new Set(["postponed", "cancelled", "added"]);

/**
 * The changes that apply to this subject and class: of a known kind (the subject-end docs, kind "end", are not
 * changes), and, for a postponement or cancellation, of a date that is still in the pattern. One whose date the
 * pattern no longer gives (the subject's days were edited later) is kept in the data but counts for nothing.
 */
function applicableChanges(
  subject: EngineSubject,
  classId: string,
  calendar: SessionCalendar,
  changes: SessionChange[],
): SessionChange[] {
  return changes.filter(
    (c) =>
      c.subjectId === subject.id &&
      c.classId === classId &&
      KINDS.has(c.kind) &&
      (c.kind === "added" ||
        (!!c.originalDate && isPatternDate(c.originalDate, subject, calendar))),
  );
}

/** Every date from `from` to `to` (inclusive) that is also inside the term's dates. */
function termDatesBetween(
  calendar: SessionCalendar,
  from: string,
  to: string,
): string[] {
  const dates: string[] = [];
  const last = to < calendar.termEnd ? to : calendar.termEnd;
  for (
    let date = from > calendar.termStart ? from : calendar.termStart;
    date <= last;
    date = addDaysIso(date, 1)
  ) {
    dates.push(date);
  }
  return dates;
}

/** The subject's sessions for one class between two dates (inclusive): the pattern, minus moved-away and cancelled dates, plus moved-to and added dates. */
export function sessionDatesFor(
  subject: EngineSubject,
  classId: string,
  calendar: SessionCalendar,
  changes: SessionChange[],
  from: string,
  to: string,
): SessionDate[] {
  const applicable = applicableChanges(subject, classId, calendar, changes);
  const takenAway = new Set(
    applicable.flatMap((c) =>
      c.kind === "added" ? [] : [c.originalDate as string],
    ),
  );
  const byDate = new Map<string, SessionDate>();
  for (const date of termDatesBetween(calendar, from, to)) {
    if (!takenAway.has(date) && isPatternDate(date, subject, calendar))
      byDate.set(date, { date, origin: "pattern" });
  }
  // A moved-to or added date counts on any day, Sunday and days off included: the dialog warns instead (section 9.1).
  for (const change of applicable) {
    const date = change.kind === "cancelled" ? null : change.newDate;
    if (date && date >= from && date <= to && !byDate.has(date)) {
      byDate.set(date, {
        date,
        origin: change.kind === "added" ? "added" : "moved",
        change,
      });
    }
  }
  return [...byDate.values()].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
  );
}

/**
 * The pattern dates between two dates (inclusive, inside the term) that a day off takes away, each with that day off,
 * so the register can say why the lesson is missing (PUBLIC_HOLIDAYS_SPEC.md 8, V-3).
 */
export function dayOffSessionsFor(
  subject: EngineSubject,
  calendar: SessionCalendar,
  from: string,
  to: string,
): { date: string; range: NonSchoolRange }[] {
  const dayOff = indexNonSchoolDays(calendar.nonSchoolDays);
  return termDatesBetween(calendar, from, to).flatMap((date) => {
    const range = dayOff(date);
    // The pattern with no days off: would the subject have met that day?
    const wouldMeet = isSubjectSessionDay(
      date,
      subject,
      calendar.termStart,
      calendar.schoolWeekDays,
      [],
    );
    return range && wouldMeet ? [{ date, range }] : [];
  });
}

/**
 * A subject's end for one class: in custom mode, the later of the block's end and the latest moved-to or added date
 * among the changes given (the caller passes that subject and class's); the block's end otherwise.
 */
// fallow-ignore-next-line unused-export -- first used by session changes PR SC-C (spec section 14)
export function subjectEnd(
  blockEnd: string,
  changes: SessionChange[],
  calendarMode: string | undefined,
): string {
  if (calendarMode !== "custom") return blockEnd;
  return changes.reduce((end, c) => {
    const date = c.kind === "cancelled" ? null : c.newDate;
    return date && date > end ? date : end;
  }, blockEnd);
}

/** Postponed sessions with no date yet. */
// fallow-ignore-next-line unused-export -- first used by session changes PR SC-D (spec section 14)
export function tbdSessions(changes: SessionChange[]): SessionChange[] {
  return changes.filter((c) => c.kind === "postponed" && c.newDate === null);
}
