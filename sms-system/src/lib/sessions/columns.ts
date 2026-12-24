import {
  applicableChanges,
  sessionDatesFor,
  type EngineSubject,
} from "./engine";
import type { SessionCalendar, SessionChange, SessionDate } from "./types";

// The subject register's columns for one week (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 7): the
// sessions, and the pattern dates a postponement or cancellation took away, shown muted so the original date stays
// visible (SC3). No Firebase import.

export type RegisterColumn =
  | ({ kind: "session" } & SessionDate)
  | { kind: "away"; date: string; change: SessionChange };

/** The sessions between two dates (inclusive), with the postponed and cancelled pattern dates among them, by date. */
export function registerColumns(
  subject: EngineSubject,
  classId: string,
  calendar: SessionCalendar,
  changes: SessionChange[],
  from: string,
  to: string,
): RegisterColumn[] {
  const sessions: RegisterColumn[] = sessionDatesFor(
    subject,
    classId,
    calendar,
    changes,
    from,
    to,
  ).map((d) => ({ kind: "session", ...d }));
  const away: RegisterColumn[] = applicableChanges(
    subject,
    classId,
    calendar,
    changes,
  )
    .filter(
      (c) =>
        c.kind !== "added" &&
        !!c.originalDate &&
        c.originalDate >= from &&
        c.originalDate <= to,
    )
    .map((change) => ({
      kind: "away",
      date: change.originalDate as string,
      change,
    }));
  return [...sessions, ...away].sort((a, b) =>
    a.date === b.date
      ? a.kind.localeCompare(b.kind) * -1
      : a.date < b.date
        ? -1
        : 1,
  );
}
