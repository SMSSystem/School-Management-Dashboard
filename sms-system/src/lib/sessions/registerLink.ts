import { isIsoDateString } from "@/lib/isoDate";
import { getWeekStart, toISO } from "@/lib/generalAttendanceLogic";

// The Subject Register opened at a subject, class, time block and week (SESSION_CHANGES_SPEC.md, PR SC-D2): the TBD
// banner on Home and the Academic Calendar's Session changes list link there, where Change session and Undo live.

const REGISTER_PATH = "/dashboard/attendance/subject";

/** The link's parameters; the page drops them once read, so a reload keeps the picks made since. */
export const REGISTER_LINK_KEYS = [
  "subject",
  "class",
  "block",
  "week",
] as const;

/** "/dashboard/attendance/subject?subject=s1&class=c1&block=t1&week=2026-12-01". */
export function registerLink(p: {
  subjectId: string;
  classId: string;
  termId: string;
  date?: string | null;
}): string {
  const params = new URLSearchParams({
    subject: p.subjectId,
    class: p.classId,
    block: p.termId,
  });
  if (p.date && isIsoDateString(p.date)) params.set("week", p.date);
  return `${REGISTER_PATH}?${params.toString()}`;
}

/**
 * The week the register opens on: the Monday of `week` when the link gives one, never later than this week (the page
 * doesn't go past today's week), else this week. `now` is Jamaica's (isoDate.ts `jamaicaNow`).
 */
export function registerStartWeek(week: string | null, now: Date): Date {
  const current = getWeekStart(now);
  if (!week || !isIsoDateString(week)) return current;
  const asked = getWeekStart(new Date(`${week}T12:00:00Z`));
  return toISO(asked) < toISO(current) ? asked : current;
}
