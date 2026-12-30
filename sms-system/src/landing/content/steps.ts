// How it works: the three step cards.

import type { ShotName } from "./site";

export const stepsSection = {
  kicker: "How it works",
  title: "Live in three steps.",
};

// Step copy approved by the owner on 2026-12-30 (LR38). Step 2 makes no promise about sign-in emails, which work only
// where they are set up for the school, and says only "students" for imports (the import page covers students, classes
// and subjects; LR23).
export const steps = [
  {
    n: "01",
    title: "Set up your school",
    body: "Add your classes, subjects, houses and term dates. Your crest and colours appear across the dashboard.",
    shot: "step-setup" as ShotName,
    alt: "The top of a demo school's dashboard, with its crest and name in the header and its colours in the menu.",
  },
  {
    n: "02",
    title: "Add your people",
    body: "Create accounts for teachers, students and parents, or bring students in from a spreadsheet. Everyone changes their password the first time they sign in.",
    shot: "step-people" as ShotName,
    alt: "A demo school's list of students, with buttons to view, edit and delete each account.",
  },
  {
    n: "03",
    title: "Go live",
    body: "Teachers take registers and enter marks; parents and students see their own grades, attendance and lessons.",
    shot: "step-register" as ShotName,
    alt: "Part of a demo class's register for the week, with present and excused marks and the first mark selected.",
  },
];
