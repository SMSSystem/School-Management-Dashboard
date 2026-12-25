// The session engine: which dates a subject meets with a class (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md,
// section 4). No Firebase import.

export { isSubjectSessionDay, isPatternDate, mayMeetOn } from "./pattern";
export {
  applicableChanges,
  dayOffSessionsFor,
  sessionDatesFor,
  subjectEnd,
  tbdSessions,
} from "./engine";
export type { EngineSubject } from "./engine";
export { addedChangeId, changeId, subjectEndId } from "./ids";
export { mayChangeSessions } from "./access";
export { registerColumns, type RegisterColumn } from "./columns";
export {
  MAX_REASON,
  MAX_SESSIONS_PER_SAVE,
  latestSessionDate,
  weekTakesSessions,
  sessionWindowOpen,
  planSessionSave,
} from "./plan";
export type {
  ChangeFields,
  PlannedAudit,
  PlanInput,
  PlannedWrite,
  SessionAction,
  SessionPlan,
  SessionRef,
  SessionTime,
} from "./plan";
export { splitSessionDocs } from "./docs";
export type { SessionCalendar, SessionChange, SubjectEnd } from "./types";
