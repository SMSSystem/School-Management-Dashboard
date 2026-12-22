import type { Step } from "nextstepjs";
import { pageTourStep } from "./pageTourStep";
import { GROUP_SET_LIMITS } from "./groupSets/types";
import type { Role } from "@/types/people";

// The Student Groups tours (GROUP_WORK_SPEC.md section 15, PR W4): "studentGroups" on the list of sets and
// "groupSetEditor" in a set. Each starts only from its page's "Take a tour" button, never by itself. Only what is
// always drawn is spotlit: the filters, New set, and the editor's Save and Add group rows. Set cards, warnings and
// notes show only sometimes, so they are explained in centred steps and the tours work on an empty page. Teachers,
// senior teachers and admins get the editing steps; the spectator gets view-only ones; a super_admin, who has no
// Student Groups page, gets none and sees no button. The limits come from GROUP_SET_LIMITS, so they can't drift.

const step = pageTourStep;

type Kind = "teacher" | "admin" | "spectator";

function kindOf(role: Role | null | undefined): Kind | null {
  switch (role) {
    case "regular_teacher":
    case "senior_teacher":
      return "teacher";
    case "institution_admin":
      return "admin";
    case "spectator":
      return "spectator";
    default:
      return null;
  }
}

const {
  groups: MAX_GROUPS,
  groupName: GROUP_NAME,
  setName: SET_NAME,
} = GROUP_SET_LIMITS;

// ── The list of sets ──

const LIST_INTRO: Record<Kind, Step> = {
  teacher: step(
    "Student Groups",
    "Here you put a class's students into groups for group work: for the subjects you teach, and, for a senior teacher, the subjects of your department. A set of groups can be used for any assignment in its class, subject and term.",
  ),
  admin: step(
    "Student Groups",
    "Here teachers and administrators put a class's students into groups for group work. A set of groups can be used for any assignment in its class, subject and term.",
  ),
  spectator: step(
    "Student Groups",
    "Here are the groups teachers have set up for each class and subject. You can open any set to see who is in each group; you can't change anything.",
  ),
};

const FILTERS = step(
  "Choose a class",
  "Pick the term, then the class, then the subject. The sets for that class, subject and term show below.",
  "#tour-student-groups-filters",
);

const NEW_SET = step(
  "Make a set",
  `New set names a set (up to ${SET_NAME} characters) and opens it, so you can add its groups. Choose a term, class and subject first.`,
  "#tour-student-groups-new",
  // The button sits at the page's right edge: the card hangs left of it, as on Assignments.
  "bottom-right",
);

const SET_CARD: Record<"editor" | "spectator", Step> = {
  editor: step(
    "A set",
    "Each set shows how many groups it has, whether it is reusable or made for one assignment, how many assignments use it, and how many students aren't in a group yet. Edit groups opens it. Rename changes its name, and Copy to next term copies it to a class of a later term, showing who it keeps and who it drops. A set an assignment uses can't be deleted until no assignment uses it; a set made for one assignment is deleted with it.",
  ),
  spectator: step(
    "A set",
    "Each set shows how many groups it has, whether it is reusable or made for one assignment, how many assignments use it, and how many students aren't in a group yet. View groups opens it to show who is in each group.",
  ),
};

const USING = step(
  "Using a set",
  "On the assignment form, tick Group assignment and pick a set. Each group then hands in one piece of work, and you grade it once for the whole group or a grade each.",
);

/** The Student Groups list's tour for this person's role; none for a super_admin. */
export function studentGroupsTourSteps(role: Role | null | undefined): Step[] {
  const kind = kindOf(role);
  if (!kind) return [];
  if (kind === "spectator")
    return [LIST_INTRO.spectator, FILTERS, SET_CARD.spectator];
  return [LIST_INTRO[kind], FILTERS, NEW_SET, SET_CARD.editor, USING];
}

// ── A set's groups ──

const EDITOR_INTRO: Record<"editor" | "spectator", Step> = {
  editor: step(
    "A group set",
    `Students not in a group are listed first, then each group with its members. A set can have up to ${MAX_GROUPS} groups. Each group has a pencil to rename it (up to ${GROUP_NAME} characters), arrows to change its place, and a button to remove it; its students go back to Not in a group.`,
  ),
  spectator: step(
    "A group set",
    "Students not in a group are listed first, then each group with its members. You can see the groups but not change them.",
  ),
};

const MOVE = step(
  "Moving students",
  "Each student has a Move to list: pick a group, or Not in a group. Moves aren't saved one at a time; a moved student is marked until you save.",
);

const SAVE = step(
  "Save your changes",
  "Save groups saves every move at once, and Discard changes undoes them. If you leave with moves unsaved, the page asks first.",
  "#tour-group-set-save",
  "bottom-right",
);

const TOOLS = step(
  "Add or make groups",
  "Add group adds an empty group. Make groups splits the class for you: choose how many students go in each group and Random or By name, check the groups it shows, then Apply. It replaces the groups you have, and nothing is saved until you press Save groups.",
  "#tour-group-set-tools",
  // The row sits at the page's left edge: the card hangs right of it, so it stays on screen.
  "top-left",
);

const WARNINGS = step(
  "Warnings",
  "The page warns when students aren't in a group, and when a group has only one member. Both are allowed: a student in no group hands in their own work. Once a group hands in work for an assignment, its members can't change, and a student who handed in alone can't join a group; the page says which.",
);

const REBUILD = step(
  "Rebuild group details",
  "Students and parents see their group from details the set keeps for them. If those ever fall out of step, for example after a student leaves the class, the page offers Rebuild group details to put them right.",
);

/** The tour of a set's groups for this person's role; none for a super_admin. */
export function groupSetEditorTourSteps(role: Role | null | undefined): Step[] {
  const kind = kindOf(role);
  if (!kind) return [];
  if (kind === "spectator") return [EDITOR_INTRO.spectator, WARNINGS];
  return [EDITOR_INTRO.editor, MOVE, SAVE, TOOLS, WARNINGS, REBUILD];
}
