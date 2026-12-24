import type { NonSchoolDayDocument } from "@/types/institution";

// The session engine's shapes (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 4).

/** A stored exception to a subject's pattern for one class (section 5.1), an `sc_…` doc of `sessionChanges`. */
export type SessionChange = {
  id: string;
  subjectId: string;
  classId: string;
  termId: string;
  kind: "postponed" | "cancelled" | "added";
  /** Postponed and cancelled: the pattern date taken away. Absent for added. */
  originalDate?: string;
  /** Postponed (null while TBD) and added: where the session is. Null for cancelled. */
  newDate: string | null;
  /** "HH:MM". Absent: a moved session keeps the original day's slots, an added one the subject's earliest slot. */
  startTime?: string;
  /** Minutes, set together with startTime. */
  duration?: number;
  reason: string;
};

/**
 * A subject's latest session for one class past its custom block's end (section 5.2), an `se_…` doc of the same
 * collection with `kind: "end"`. `changeId` names the change whose new date is `endDate`.
 */
export type SubjectEnd = {
  id: string;
  subjectId: string;
  classId: string;
  termId: string;
  endDate: string;
  changeId: string;
};

/** One date a subject meets with one class, and where it came from. */
export type SessionDate = {
  date: string;
  origin: "pattern" | "moved" | "added";
  change?: SessionChange;
};

/** The calendar a class follows: its term's (time block's) dates, school week days and days off. */
export type SessionCalendar = {
  termStart: string;
  termEnd: string;
  schoolWeekDays: number[];
  nonSchoolDays: NonSchoolDayDocument[];
};
