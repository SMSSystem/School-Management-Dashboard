// The holiday manager's words and order (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md 7.4): one list sorted by
// date with a filter, each row's tags, the Christmas-on-Saturday hint and Refresh's report. Pure, so it is tested
// without the screen.

import { boxingDayOnSunday, publicHolidaysBetween } from "./publicHolidays";
import type { RefreshPlan } from "./holidayRefresh";
import type { NonSchoolDayDocument } from "./firebase";

export type HolidayFilter = "all" | "public" | "closures";

export const HOLIDAY_FILTERS: { value: HolidayFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "public", label: "Public holidays" },
  { value: "closures", label: "School closures" },
];

type Day = Pick<
  NonSchoolDayDocument,
  | "type"
  | "date"
  | "startDate"
  | "endDate"
  | "source"
  | "statutoryDate"
  | "editedByAdmin"
>;

const firstDate = (d: Day) => (d.type === "range" ? d.startDate : d.date) ?? "";

/** One list by date, the filter applied; a range sorts by its first day. */
export function holidayListRows<T extends Day>(
  days: T[],
  filter: HolidayFilter,
): T[] {
  return days
    .filter(
      (d) =>
        filter === "all" ||
        (filter === "public") === (d.source === "public_holiday"),
    )
    .sort((a, b) => firstDate(a).localeCompare(firstDate(b)));
}

/** "Sat 23 May 2026": the day of the week matters for holidays, which move off weekends. */
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatHolidayDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[weekday]} ${d} ${MONTHS[m - 1]} ${y}`;
}

export function holidayDateText(d: Day): string {
  if (d.type === "range")
    return `${formatHolidayDate(d.startDate ?? "")} to ${formatHolidayDate(d.endDate ?? "")}`;
  return formatHolidayDate(d.date ?? "");
}

export const holidaySourceText = (d: Day) =>
  d.source === "public_holiday" ? "Public holiday" : "School closure";

/** "Edited" when an admin changed a holiday from the rules, else "Observed" when a weekend rule moved it. */
export function holidayTag(d: Day): "Edited" | "Observed" | null {
  if (d.editedByAdmin) return "Edited";
  return d.statutoryDate ? "Observed" : null;
}

/** The years in the scope whose Boxing Day, 26 December, is a Sunday the Act doesn't move (spec 4.1). */
export function boxingDayHintYears(startIso: string, endIso: string): number[] {
  const years: number[] = [];
  for (
    let y = Number(startIso.slice(0, 4));
    y <= Number(endIso.slice(0, 4));
    y++
  ) {
    const boxing = `${y}-12-26`;
    if (startIso <= boxing && boxing <= endIso && boxingDayOnSunday(y))
      years.push(y);
  }
  return years;
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** What Refresh did, in one sentence or two. */
export function refreshReport(plan: RefreshPlan): string {
  if (plan.add.length === 0 && plan.turnOff.length === 0)
    return "Nothing to add. Every public holiday is already here.";
  const parts: string[] = [];
  if (plan.add.length > 0)
    parts.push(
      `Added ${plural(plan.add.length, "holiday", "holidays")}: ${plan.add
        .map((h) => `${h.name}, ${formatHolidayDate(h.observedDate)}`)
        .join("; ")}.`,
    );
  if (plan.turnOff.length > 0)
    parts.push(
      `Turned off ${plural(plan.turnOff.length, "old weekend entry", "old weekend entries")}: ${plan.turnOff
        .map((t) => `${t.reason}, ${formatHolidayDate(t.date)}`)
        .join("; ")}.`,
    );
  return parts.join(" ");
}

/** "Easter 2027: Ash Wednesday Wed 10 Feb, Good Friday Fri 26 Mar, Easter Monday Mon 29 Mar." for the draft check. */
export function easterLine(startIso: string, endIso: string): string | null {
  const easter = publicHolidaysBetween(startIso, endIso).filter((h) =>
    ["ash_wednesday", "good_friday", "easter_monday"].includes(h.key),
  );
  if (easter.length === 0) return null;
  const year = easter[0].observedDate.slice(0, 4);
  const short = (iso: string) => formatHolidayDate(iso).replace(/ \d{4}$/, "");
  return `Easter ${year}: ${easter.map((h) => `${h.name} ${short(h.observedDate)}`).join(", ")}.`;
}
