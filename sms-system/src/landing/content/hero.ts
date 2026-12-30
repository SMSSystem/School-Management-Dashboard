// The hero and the trust strip under it.

import type { ShotName } from "./site";

export const hero = {
  eyebrow: "School management, made calm",
  title: "Run your whole school from one place.",
  body: "Attendance, grades, report cards and exams for administrators, teachers, parents and students. Each person sees what is theirs, and nothing else.",
  shot: "dashboard" as ShotName,
  /** How wide the hero's laptop screenshot is drawn. public/landing-boot.js preloads it with the same value. */
  shotSizes: "(min-width: 64rem) 46vw, 90vw",
  shotAlt:
    "The administrator home page of a demo school, with totals for students, teachers, parents and classes and an attendance chart.",
  phoneShotAlt:
    "The attendance register of a demo class on a phone, with present, absent, late and sick marks.",
};

export const trust = [
  "Dashboards for administrators, teachers, parents and students",
  "Each school's data kept apart",
  "Registers that keep working when the connection drops",
  "No advertising or tracking cookies",
];
