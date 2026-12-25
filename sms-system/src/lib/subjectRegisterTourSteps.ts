import type { Step } from "nextstepjs";
import { pageTourStep } from "./pageTourStep";
import type { Role } from "@/types/people";

// The Subject Register's tour (session changes PR SC-D4, SESSION_CHANGES_SPEC.md section 14). It is started by the
// page's "Take a tour" button, never by itself, and it never opens a dialog or asks anyone to act. The button shows
// only once a subject and class are chosen, so it spotlights only what is always drawn then: the heading, the picks
// and the week bar. The grid, Change session, Add a session, changed columns and the "to be determined" list may be
// missing (a week with no sessions, a past term, nothing changed), so they are explained in centred steps. Tour text is
// plain, so "TBD" is spelled out (spec 9.3).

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
  "Mark each student in a session's column, or use Fill to mark the whole column at once. Each session date has its own Save button. Without internet, a save waits on this device and goes through when you're back online.",
);

const CHANGE = step(
  "Changing a session",
  "Change session under a date moves it to another date, postpones it with the new date to be determined, cancels it, or undoes an earlier change. Give a reason: the class sees it. A session whose register is already saved can't be changed. In a school with time blocks, a session can move up to 120 days past the block's end, and the class's assignments for that subject then end at that last session.",
);

const ADD = step(
  "Adding a session",
  "Add a session, above the grid, holds an extra lesson: give its date, start time and length.",
);

const CHANGED = step(
  "Changed sessions",
  "A moved session's column says Moved from and its old date; an added one says Added. A postponed or cancelled session stays greyed in its old place with the reason and is never marked overdue. Sessions postponed with no new date yet are listed above the grid, each with Change session to set a date.",
);

const ADMIN_LIST = step(
  "Every change in one place",
  "On the Academic Calendar, each time block's Session changes button lists every session of the block that was postponed, cancelled or added, with the ones still waiting for a date first. Every change is also recorded in the Audit Log.",
);

/** The steps for this person's role. */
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
        CHANGED,
        ADMIN_LIST,
      ];
    case "senior_teacher":
    case "regular_teacher":
      return [HEADING, PICKS.teacher, WEEK, MARKING, CHANGE, ADD, CHANGED];
    default:
      return [HEADING];
  }
}
