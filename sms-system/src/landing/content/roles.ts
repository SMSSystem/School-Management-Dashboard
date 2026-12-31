// Who it's for (LANDING_REDESIGN_SPEC.md 7.1, LR9, LR43, LR44): one tab per role, each with a sentence, three points
// and that role's home page in the demo school. Copy approved by the owner with the LR-D3b plan on 2026-12-30; two
// Administrators points were then corrected to match the app (imports, the audit log) and approved at the Chrome check.
//
// Keep it true. Each point names something that role has in the app:
// - the menus: src/lib/sidebarNav.ts. Students do not see Report Cards, Progress Reports or Disciplinary Action
//   (STUDENT_TEMPORARILY_HIDDEN), and teachers do not see the Teachers or Parents lists (TEACHER_TEMPORARILY_HIDDEN),
//   so no point offers them those;
// - the Teachers tab is what every teacher has: the demo's Regular teacher, never a head of department's extras (the
//   General and Summary Registers, department totals);
// - imports: content/import.ts. Students, registers, Gradebook marks, results and disciplinary records, not classes,
//   terms or subjects;
// - the audit log: content/included.ts ("who changed what, and when").
// The pictures are each role's home page below the demo's own header (LR44), captured with
// internal/regarding-landing-redesign/lr-d3b-roles/ (gitignored). Recapture them when a home page changes.

import type { ShotName } from "./site";

export type Role = {
  /** The tab and panel ids' suffix. */
  id: string;
  /** The tab's label, and the panel's heading. */
  tab: string;
  sentence: string;
  points: [string, string, string];
  shot: ShotName;
  alt: string;
};

export const roles: {
  kicker: string;
  title: string;
  body: string;
  /** The tab row's accessible name. */
  tabsLabel: string;
  items: Role[];
} = {
  kicker: "Who it's for",
  title: "Made for everyone at your school",
  body: "Each person signs in to a home page made for their role, and sees only what is theirs.",
  tabsLabel: "Roles",
  items: [
    {
      id: "admin",
      tab: "Administrators",
      sentence: "Run the whole school from one home page.",
      points: [
        "See the day's totals and attendance, and anything waiting for you, such as new registrations.",
        "Set up classes, terms and subjects, and import students and past records from spreadsheets.",
        "Generate report cards and progress reports, and see who changed what in the audit log.",
      ],
      shot: "role-admin",
      alt: "The administrator home page of a demo school, with totals for students, teachers, parents and classes, and an attendance chart.",
    },
    {
      id: "teacher",
      tab: "Teachers",
      sentence: "Your week, your classes and your marking in one place.",
      points: [
        "See your lessons for the week, with changed lessons marked, and the work still to grade.",
        "Take subject registers, write lesson plans and share lesson notes with your classes.",
        "Set assignments and exams, grade with rubrics, and keep marks in the Gradebook.",
      ],
      shot: "role-teacher",
      alt: "A teacher's home page in a demo school, with the classes and students they teach, work waiting to be graded, and today's classes.",
    },
    {
      id: "parent",
      tab: "Parents",
      sentence: "Keep up with each of your children at school.",
      points: [
        "See their attendance, results and timetable, and the school's announcements.",
        "Read the lesson notes and assignments their classes are given.",
        "Download report cards and progress reports, and see merits and disciplinary records.",
      ],
      shot: "role-parent",
      alt: "A parent's home page in a demo school, with a button for each child and that child's next class.",
    },
    {
      id: "student",
      tab: "Students",
      sentence: "Know what's next and what's due.",
      points: [
        "See your next class and your next exam as soon as you sign in.",
        "Open lesson notes, hand in assignments from a phone or computer, and sit exams in the app.",
        "Check your own attendance and results.",
      ],
      shot: "role-student",
      alt: "A student's home page in a demo school, with an exam open to take now and their next class.",
    },
  ],
};
