// The live register (LANDING_REDESIGN_SPEC.md, 7.3): a copy of the app's general attendance register being marked.
// Copy approved by the owner on 2026-12-30 (LR39). The mark letters and their names come from the app itself
// (src/lib/attendanceStates.ts, LR32), so a renamed mark changes the mock too. The students are invented: none of
// their names is in the demo school's data or any real school's.

import {
  ATTENDANCE_STATE_LABELS,
  type AttendanceState,
} from "@/lib/attendanceStates";

/** The marks the mock uses: everyone is filled with Present, then three change. */
export type RegisterMark = Extract<AttendanceState, "P" | "A" | "L" | "S">;

export const markLabel = (mark: AttendanceState) =>
  ATTENDANCE_STATE_LABELS[mark];

const students: { name: string; mark: RegisterMark }[] = [
  { name: "Amara Duncan", mark: "P" },
  { name: "Chloe Wells", mark: "P" },
  { name: "Dwayne Ebanks", mark: "A" },
  { name: "Esther Moss", mark: "P" },
  { name: "Felix Okafor", mark: "L" },
  { name: "Gianna Patel", mark: "P" },
  { name: "Hassan Hayle", mark: "P" },
  { name: "Nadia Owen", mark: "S" },
];

export const register = {
  kicker: "Attendance",
  title: "Mark a register in a few taps",
  body: "Fill a session with Present, change the few who are absent, late or sick, then save.",
  /** The whole mock is one picture (`role="img"`); this is what it shows. */
  description:
    "A class register being marked: the morning session filled with Present, then one student marked absent, one late and one sick, then saved.",
  replay: "Replay",
  replayLabel: "Replay the register animation",
  // The app's own labels (attendance/general, FillColumnButton.tsx, FillConfirmDialog.tsx), with dates written the
  // landing page's way.
  pageTitle: "General Attendance Register",
  className: "Grade 4B",
  week: "Week of 1 Feb",
  studentHeader: "Student",
  day: "Wed",
  date: "3 Feb",
  session: "AM",
  fill: "Fill",
  fillAs: "Fill as…",
  fillWith: "P" as RegisterMark,
  cancel: "Cancel",
  /** savedMessage() in src/lib/offline/copyLabels.ts: "<session> register for <date> saved." */
  saved: "AM register for 3 Feb 2027 saved.",
  students,
};
