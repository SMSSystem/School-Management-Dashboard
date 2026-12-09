import type { Step } from "nextstepjs";
import { pageTourStep } from "./pageTourStep";
import { canManage } from "./roleCapabilities";
import type { Role } from "@/types/people";
import type { PeoplePage } from "./peopleFilters";

// The four people-list tours (docs/miscellaneous-specs/PEOPLE_LIST_FILTERS_SPEC.md, section 10). Each starts only
// from the page's "Take a tour" button (P11), which shows once the list has loaded and has a row, so every target
// below exists. The targets are on the shared filter bar (components/PeopleFilterBar.tsx), the "+" link and the
// first row. Clear all filters shows only while a filter is on, so its step is centred. Columns that are hidden on
// phones are never targets. The steps come from the page and the role alone (useTourSteps builds every tour from
// the role): admins (canManage) also get Signed in and Add. A super admin's Students, Teachers and Parents lists
// are empty (P8), so those have no tour.

export const PEOPLE_TOURS = {
  students: "peopleStudents",
  teachers: "peopleTeachers",
  parents: "peopleParents",
  spectators: "peopleSpectators",
} as const;

export type PeopleTourName = (typeof PEOPLE_TOURS)[PeoplePage];

/** The id of a row's <tr>: only the first row on the page is the tour's target. */
export function rowTourId(
  id: string,
  rows: readonly { id: string }[],
): string | undefined {
  return rows[0]?.id === id ? "tour-people-row" : undefined;
}

const step = pageTourStep;

const PLURAL: Record<PeoplePage, string> = {
  students: "students",
  teachers: "teachers",
  parents: "parents",
  spectators: "spectators",
};

const INTRO: Record<PeoplePage, Step> = {
  students: step(
    "The Students list",
    "Every student in your institution, in A–Z order by name, 20 to a page. The filters above the table narrow it down.",
  ),
  teachers: step(
    "The Teachers list",
    "Every teacher in your institution, in A–Z order by name, 20 to a page. The filters above the table narrow it down.",
  ),
  parents: step(
    "The Parents list",
    "Every parent and guardian in your institution, with the students they are linked to, in A–Z order by name. The filters above the table narrow it down.",
  ),
  spectators: step(
    "The Spectators list",
    "Spectators are read-only accounts, such as a principal, board member or inspector. They are listed here in A–Z order by name.",
  ),
};

const SEARCH = step(
  "Search by name",
  "Type any part of a name. The list narrows as you type.",
  "#tour-people-search",
  "bottom-left",
);

const EXTRA: Partial<Record<PeoplePage, Step>> = {
  students: step(
    "Class",
    "Show only the students in one class, or the ones with No class yet.",
    "#tour-people-extra",
    "bottom-left",
  ),
  teachers: step(
    "Subject",
    "Show only the teachers on one subject, its assistants included, or the ones on No subjects.",
    "#tour-people-extra",
    "bottom-left",
  ),
};

const gender = (page: PeoplePage) =>
  step(
    "Gender",
    page === "students"
      ? "Male, Female or Not recorded. Every new student has a gender, so Not recorded means an older record that has none yet."
      : `Male, Female or Not recorded. Gender is optional for ${PLURAL[page]}, so Not recorded is common: it means nobody has entered one.`,
    "#tour-people-gender",
    "bottom-left",
  );

const SIGN_IN = step(
  "Signed in",
  "Signed in means the person has signed in and chosen their own password. Not signed in yet means they have not. Unknown is an older account the app cannot tell about. Only administrators see this filter.",
  "#tour-people-signin",
  "bottom-left",
);

const LETTERS = step(
  "First letter",
  "Show only the names that start with a letter; # is for names that start with anything else. Letters nobody matches are dimmed. On a phone, swipe the row sideways. Press the chosen letter again to go back to All.",
  "#tour-people-letters",
);

const STACK = step(
  "Filters add up",
  "Every filter works with the others and with the search. While any of them is on, Clear all filters appears next to the count and turns them all off at once. Your choices are kept until you sign out.",
);

const COUNT = step(
  "How many match",
  "This line says how many people match and how many there are in all, and it changes with every filter.",
  "#tour-people-count",
  "bottom-left",
);

const ROW: Record<PeoplePage, { admin: string; other: string }> = {
  students: {
    admin:
      "View details opens the student's page. The other buttons edit the student, deactivate or reactivate the account, clear a stuck sign-in, email sign-in details and delete the account.",
    other: "View details opens the student's own page.",
  },
  teachers: {
    admin:
      "View details opens the teacher's page. The other buttons edit the teacher, deactivate or reactivate the account, clear a stuck sign-in, email sign-in details and delete the account.",
    other: "View details opens the teacher's own page.",
  },
  parents: {
    admin:
      "Each row shows the parent and the students they are linked to. The buttons edit the parent, deactivate or reactivate the account, and clear a stuck sign-in.",
    other: "Each row shows the parent and the students they are linked to.",
  },
  spectators: {
    admin:
      "Each row shows the spectator and whether they have signed in. The buttons deactivate or reactivate the account and clear a stuck sign-in.",
    other: "Each row shows the spectator's name and email.",
  },
};

const row = (page: PeoplePage, admin: boolean) =>
  step(
    "Each person",
    admin ? ROW[page].admin : ROW[page].other,
    "#tour-people-row",
  );

const ADD: Record<PeoplePage, string> = {
  students:
    "The round + at the end of this row adds a student. It opens Create User with the role already chosen.",
  teachers:
    "The round + at the end of this row adds a teacher. It opens Create User with the role already chosen.",
  parents:
    "The round + at the end of this row adds a parent. It opens Create User with the role already chosen, ready to link their children.",
  spectators:
    "The round + at the end of this row adds a spectator. It opens Create User with the role already chosen.",
};

// The whole search row, not the "+" alone: on a phone the "+" is at the right edge and on a desktop it is next to the
// search box, so a card aligned to the row's left edge is the one placement that stays on screen at every width.
const add = (page: PeoplePage) =>
  step("Adding someone", ADD[page], "#tour-people-search-row", "bottom-left");

// The password-request badge (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md §15, D13). Only school
// administrators and spectators see badges (hooks/useOpenPasswordRequests.ts), and only while the school's switch is
// open, so useTourSteps passes `badges` from the switch. A badge shows only on someone who asked, so the step is centred.
const BADGE = {
  admin: step(
    "Password change requested",
    "A key badge on a row means this person asked for a password change. Select it to open Password requests.",
  ),
  spectator: step(
    "Password change requested",
    "A key badge means this person asked for a password change. An administrator handles it.",
  ),
};

/** The steps of one people-list tour for this person's role. `badges`: the school takes password requests. */
export function peopleTourSteps(
  page: PeoplePage,
  role: Role | null | undefined,
  badges = false,
): Step[] {
  if (!role) return [];
  // A super admin's institution is "*", so these three lists are empty and offer no filters or tour (P8).
  if (role === "super_admin" && page !== "spectators") return [];
  const admin = canManage(role);
  const extra = EXTRA[page];
  return [
    INTRO[page],
    SEARCH,
    ...(extra ? [extra] : []),
    gender(page),
    ...(admin ? [SIGN_IN] : []),
    ...(badges && role === "institution_admin" ? [BADGE.admin] : []),
    LETTERS,
    ...(badges && role === "spectator" ? [BADGE.spectator] : []),
    STACK,
    COUNT,
    row(page, admin),
    ...(admin ? [add(page)] : []),
  ];
}
