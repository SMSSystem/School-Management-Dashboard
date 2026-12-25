import type { Step } from "nextstepjs";
import { pageTourStep } from "./pageTourStep";
import type { Role } from "@/types/people";
import { DAYS_PAST_END } from "./sessions/plan";

// The Subject Register's tour (session changes PR SC-D4, SESSION_CHANGES_SPEC.md section 14). It is started by the
// page's "Take a tour" button, never by itself, and it never opens a dialog or asks anyone to act. The button shows
// only once a subject and class are chosen, so it spotlights only what is always drawn then: the heading, the picks
// and the week bar. The grid, Change session, Add a session, changed columns and the "to be determined" list may be
// missing (a week with no sessions, a past term, nothing changed), so they are explained in centred steps. Tour text is
// plain, so "TBD" is spelled out (spec 9.3). Admins and teachers get the whole tour; a spectator, who only reads the
// register, a short one; a super_admin none, and sees no button (as on the Assignments list).

const step = pageTourStep;

const HEADING = step(
  "The subject register",
  "One register per subject and class: a column for each session in the week, a row for each enrolled student. The line under the title names the subject and class you're looking at.",
  "#tour-register-heading",
  "bottom-left",
);

const PICKS = {
  admin: step(
    "Choosing the register",
    "Pick a subject, then a class. You can open any subject's register. In a school with time blocks, the first menu picks the block.",
    "#tour-register-picks",
    "bottom-right",
  ),
  teacher: step(
    "Choosing the register",
    "Pick one of your subjects, then a class. In a school with time blocks, the first menu picks the block.",
    "#tour-register-picks",
    "bottom-right",
  ),
};

const WEEK = step(
  "Moving through weeks",
  "Use the arrows to move a week at a time. A week with no sessions says so; a past term opens read-only.",
  "#tour-register-week",
  "bottom-left",
);

const MARKING = step(
  "Marking and saving",
  "Mark each student in a session's column, or use Fill to mark the whole column at once. Once you mark a session date, it gets its own Save button. Where your school has offline saving on, a save made without internet waits on this device and goes through when you're back online.",
);

// SMS-157: the register drops both buttons once a time block is past its window.
const WINDOW = `In a school with time blocks, this button stays only while the block's dates allow: until ${DAYS_PAST_END} days after it ends.`;

const CHANGE = step(
  "Changing a session",
  `Change session under a date moves it to another date, postpones it with the new date to be determined, cancels it, or undoes an earlier change. Give a reason: the class sees it. A session whose register is already saved can't be changed. In a school with time blocks, a session can move up to ${DAYS_PAST_END} days past the block's end, and the class's assignments for that subject may then be due as late as that last session. ${WINDOW}`,
);

const ADD = step(
  "Adding a session",
  `Add a session, above the grid, holds an extra lesson: give its date, start time and length. ${WINDOW}`,
);

const CHANGED = {
  staff: step(
    "Changed sessions",
    "A moved session's column says Moved from and its old date; an added one says Added. A postponed or cancelled session stays greyed in its old place with the reason and is never marked overdue. Sessions postponed with no new date yet are listed above the grid, each with Change session to set a date.",
  ),
  readOnly: step(
    "Changed sessions",
    "Teachers and administrators can move, postpone, cancel or add sessions. A moved session's column says Moved from and its old date; an added one says Added. A postponed or cancelled session stays greyed in its old place with the reason and is never marked overdue.",
  ),
};

const ADMIN_LIST = step(
  "Where changes are listed",
  "In a school with time blocks, each time block's Session changes button on the Academic Calendar lists every session of the block that was postponed, cancelled or added, with the ones still waiting for a date first. Every change is also recorded in the Audit Log.",
);

/** The steps for this person's role; none for a super_admin. */
export function subjectRegisterTourSteps(
  role: Role | null | undefined,
): Step[] {
  switch (role) {
    case "institution_admin":
      return [
        HEADING,
        PICKS.admin,
        WEEK,
        MARKING,
        CHANGE,
        ADD,
        CHANGED.staff,
        ADMIN_LIST,
      ];
    case "senior_teacher":
    case "regular_teacher":
      return [
        HEADING,
        PICKS.teacher,
        WEEK,
        MARKING,
        CHANGE,
        ADD,
        CHANGED.staff,
      ];
    case "spectator":
      return [HEADING, PICKS.admin, WEEK, CHANGED.readOnly];
    case "super_admin":
      return [];
    default:
      return [HEADING];
  }
}
