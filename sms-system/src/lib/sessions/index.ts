// The session engine: which dates a subject meets with a class (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md,
// section 4). No Firebase import.

export { isSubjectSessionDay, isPatternDate, mayMeetOn } from "./pattern";
export {
  dayOffSessionsFor,
  sessionDatesFor,
  subjectEnd,
  tbdSessions,
} from "./engine";
export type { SessionCalendar, SessionChange } from "./types";
