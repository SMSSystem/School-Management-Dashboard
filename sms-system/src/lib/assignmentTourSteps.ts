import type { Step } from "nextstepjs";
import { pageTourStep } from "./pageTourStep";
import {
  limitMb,
  RECORD_FILES_MAX,
  SUBMISSION_FILE_BYTES,
  SUBMISSION_MAX_ATTEMPTS,
  SUBMISSION_TOTAL_BYTES,
} from "./fileLimits";
import type { Role } from "@/types/people";

// The Assignments tours (SUBMISSION_FILES_SPEC.md section 15, PR F2): "assignments" on the list and "assignmentPage"
// on an assignment's page. Each starts only from the page's "Take a tour" button, never by itself. Only what is always
// drawn and small enough for the card to fit beside it is spotlit (the + button, the assignment's details, the roster's
// heading and the "your work" area). The list is centred, since a full page of rows leaves no room for the card; the
// subject filter, the "Has ungraded work" box and the rubric show only sometimes, so they are explained in centred steps and the tours work on an empty list and outside a term's last 14 days. The steps come
// from the role alone. A super_admin gets none and sees no button (owner, 2026-12-14). The limits in the words come
// from fileLimits.ts, so they can't drift from what the upload checks.

const step = pageTourStep;

type Kind = "teacher" | "admin" | "spectator" | "student" | "parent";

function kindOf(role: Role | null | undefined): Kind | null {
  switch (role) {
    case "regular_teacher":
    case "senior_teacher":
      return "teacher";
    case "institution_admin":
      return "admin";
    case "spectator":
      return "spectator";
    case "student":
      return "student";
    case "parent":
      return "parent";
    default:
      return null;
  }
}

const FILES = RECORD_FILES_MAX;
const FILE_MB = limitMb(SUBMISSION_FILE_BYTES);
const TOTAL_MB = limitMb(SUBMISSION_TOTAL_BYTES);
const ATTEMPTS = SUBMISSION_MAX_ATTEMPTS;

// ── The list ──

const LIST_INTRO: Record<Kind, Step> = {
  teacher: step(
    "Assignments",
    "Here are the assignments you set, and, for a senior teacher, those of the regular teachers in your department. Students hand in their work on each assignment's page, and you grade it there.",
  ),
  admin: step(
    "Assignments",
    "Here are all of your school's assignments. Students hand in their work on each assignment's page, where teachers and administrators grade it.",
  ),
  spectator: step(
    "Assignments",
    "Here are all of the school's assignments. You can open any of them to see the work handed in and its grades; you can't change anything.",
  ),
  student: step(
    "Your assignments",
    "Here is the work set for your classes, with when it is due. Open one to hand in your work.",
  ),
  parent: step(
    "Your child's assignments",
    "Here is the work set for your child's classes, with when it is due. Open one to see what your child handed in and its grade.",
  ),
};

const ADD = step(
  "Set an assignment",
  "The + button adds one: the subject, class, due date and, if you like, an earlier due time (Jamaica time). Submissions close 3 days before the term ends unless you pick another date. You can attach a file and a rubric.",
  "#tour-assignments-add",
  // The + sits at the page's right edge: the card hangs left of it, as on Schedule.
  "bottom-right",
);

const SUBJECTS = step(
  "Filter by subject",
  "When there are assignments in more than one subject, the buttons above the list show one subject at a time.",
);

const UNGRADED = step(
  "Work still to grade",
  "In a term's last 14 days, an assignment with work not yet graded shows how much, and a Has ungraded work box shows only those. Ungraded files are removed at the term's end, so grade them in time.",
);

const LIST: Record<Kind, Step> = {
  teacher: step(
    "The list",
    "Each assignment shows its subject, class, teacher and due date. Open one to see the class's work, or use the pencil to edit it.",
  ),
  admin: step(
    "The list",
    "Each assignment shows its subject, class, teacher and due date. Open one to see the class's work. Only administrators can delete an assignment, which also deletes the work handed in for it.",
  ),
  spectator: step(
    "The list",
    "Each assignment shows its subject, class, teacher and due date. Open one to see its details and the class's statuses and grades.",
  ),
  student: step(
    "The list",
    "Each assignment shows its subject and due date. Work is due by 11:59 pm Jamaica time on that day, unless your teacher set an earlier time.",
  ),
  parent: step(
    "The list",
    "Each assignment shows its subject and due date. Open one to see your child's work; it shows Returned when the teacher has handed it back to be done again.",
  ),
};

/** The Assignments list's tour for this person's role; none for a super_admin. */
export function assignmentListTourSteps(role: Role | null | undefined): Step[] {
  const kind = kindOf(role);
  if (!kind) return [];
  if (kind === "teacher" || kind === "admin")
    return [LIST_INTRO[kind], ADD, SUBJECTS, UNGRADED, LIST[kind]];
  return [LIST_INTRO[kind], SUBJECTS, LIST[kind]];
}

// ── An assignment's page ──

const DETAILS: Record<"staff" | "family", Step> = {
  staff: step(
    "The assignment",
    "Its title, subject, class and teacher, and when it is due. Students can hand in work, late if need be, until it closes: 3 days before the term ends unless the teacher picked another date.",
    "#tour-assignment-info",
  ),
  family: step(
    "The assignment",
    "Its title, subject, class and teacher, and when it is due: by 11:59 pm Jamaica time on that day, unless the teacher set an earlier time.",
    "#tour-assignment-info",
  ),
};

const RUBRIC = step(
  "The rubric",
  "If the teacher chose a rubric, it shows below the details, one criterion at a time, so everyone can see how the work is marked.",
);

const ROSTER: Record<"grader" | "spectator", Step> = {
  grader: step(
    "The class",
    "Each student is listed with the status of their work: not submitted, submitted, late, graded or returned. Grade opens their files, the rubric and the score.",
    "#tour-assignment-roster",
    "bottom-left",
  ),
  spectator: step(
    "The class",
    "Each student is listed with the status of their work and its grade. You can't open, download or grade the work.",
    "#tour-assignment-roster",
    "bottom-left",
  ),
};

const GRADING = step(
  "Grading and returning",
  `In Grade, Download saves a file, and Download all saves them in one zip on a computer. A downloaded file is kept on this device, encrypted, for up to 14 days. Once graded, work can't be resubmitted unless you press Return for resubmission, which removes the grade; a student has ${ATTEMPTS} attempts in all.`,
);

const FILES_GO: Record<"staff" | "family", Step> = {
  staff: step(
    "When files are removed",
    "To save space, students' files are kept until the term ends, or 14 days after grading if that is sooner, then removed when the assignment is next opened or in the monthly clean-up. The grade and the file names stay; the record goes 182 days after hand-in.",
  ),
  family: step(
    "When files are removed",
    "The files are kept until the term ends, or 14 days after the work is graded if that is sooner; the page says until when. After that they are removed to save space, and the grade and the file names stay.",
  ),
};

const REMINDER = step(
  "Before the term ends",
  "From 14 days before the term ends, a banner above the class says how much work is still ungraded, and those students are listed first. From 3 days before, it warns that the files will be removed.",
);

const SAFE: Record<"staff" | "family", Step> = {
  staff: step(
    "Opening files safely",
    "Nothing scans handed-in files for viruses. Open them with up-to-date software, and never turn on macros or editing in a student's file.",
  ),
  family: step(
    "Opening files safely",
    "Nothing scans handed-in files for viruses. Open them with up-to-date software, and never turn on macros or editing in a file.",
  ),
};

const HAND_IN = step(
  "Handing in your work",
  `Add files with Choose files, drop them on the page, or use Take photo on a phone. You can hand in up to ${FILES} files, ${FILE_MB} MB each and ${TOTAL_MB} MB in all. Press Submit and keep the page open until it says your work was submitted; Cancel stops it, and Retry sends the same files again. Closes on says the last day you can hand in, late if need be.`,
  "#tour-assignment-work",
  "top",
);

const RESUBMIT = step(
  "Handing in again",
  `You can hand in again up to ${ATTEMPTS} times, until the assignment closes or your teacher grades it; each time replaces all your files. If your teacher returns graded work, it shows Returned and you can hand it in again.`,
);

const CHILD_WORK = step(
  "Your child's work",
  "Here is what your child handed in and its grade. Download saves a file, and Download all saves them in one zip on a computer. A downloaded file is kept on this device, encrypted, for up to 14 days, and only your account can open it.",
  "#tour-assignment-work",
  "top",
);

/** The tour of an assignment's page for this person's role; none for a super_admin. */
export function assignmentPageTourSteps(role: Role | null | undefined): Step[] {
  switch (kindOf(role)) {
    case "teacher":
    case "admin":
      return [
        DETAILS.staff,
        RUBRIC,
        ROSTER.grader,
        GRADING,
        FILES_GO.staff,
        REMINDER,
        SAFE.staff,
      ];
    case "spectator":
      return [DETAILS.staff, RUBRIC, ROSTER.spectator];
    case "student":
      return [DETAILS.family, RUBRIC, HAND_IN, RESUBMIT, FILES_GO.family];
    case "parent":
      return [DETAILS.family, RUBRIC, CHILD_WORK, FILES_GO.family, SAFE.family];
    default:
      return [];
  }
}
