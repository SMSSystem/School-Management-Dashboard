// The feature story: the section heading and one entry per feature.

import type { ShotName } from "./site";

export type Story = {
  id: string;
  kicker: string;
  title: string;
  body: string;
  shot: ShotName;
  alt: string;
  tint: "blue" | "lavender" | "mint";
};

export const featuresSection = {
  kicker: "Features",
  title: "Everything a school day needs, nothing it doesn’t.",
};

export const stories: Story[] = [
  {
    id: "attendance",
    kicker: "Attendance",
    title: "Registers that keep up with the school day.",
    body: "Take AM and PM registers in a few taps, fill a whole session at once, then change only the marks that differ. At schools that switch it on, staff registers keep working offline and send when the connection is back.",
    shot: "attendance",
    alt: "The general attendance register for a demo class, with present, absent, late and sick marks across the week.",
    tint: "blue",
  },
  {
    id: "gradebook",
    kicker: "Gradebook",
    title: "One gradebook for every class and subject.",
    body: "Enter coursework and exam marks in a single grid. Weights are applied for you and averages update as you type.",
    shot: "gradebook",
    alt: "A gradebook grid with homework, quiz, class test and term exam columns and each student's average.",
    tint: "lavender",
  },
  {
    id: "report-cards",
    kicker: "Report cards",
    title: "Report cards from the marks you already have.",
    body: "Averages and class positions are worked out from the gradebook, ready to review and print for every student.",
    shot: "report-cards",
    alt: "A list of report cards showing each student's class, average and class position.",
    tint: "mint",
  },
  {
    id: "exams",
    kicker: "Exams",
    title: "Exams planned, timed and in the right room.",
    body: "Schedule term exams by class, date, time and room, and set exams online for students to take.",
    shot: "exams",
    alt: "A list of term exams with class, date, time, room and total marks.",
    tint: "blue",
  },
  {
    id: "lessons",
    kicker: "Lessons",
    title: "Lesson notes and rubrics, shared in one place.",
    body: "Teachers write lesson notes for their classes, attach files and share rubrics, so students and parents can follow along.",
    shot: "lessons",
    alt: "A list of lesson notes with titles, classes, subjects and teachers.",
    tint: "lavender",
  },
];
