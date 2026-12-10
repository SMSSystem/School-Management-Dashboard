import { useMemo, useState } from "react";
import Calendar from "react-calendar";
import "react-calendar/dist/Calendar.css";
import "./monthCalendar.css";
import { DayOffIcon } from "@/components/DayOffIcon";
import { addDaysIso, isoFromParts, todayIso } from "@/lib/isoDate";
import { formatHolidayDate } from "@/lib/holidayManagerLogic";
import {
  nonSchoolLabel,
  nonSchoolLabelInline,
  upcomingDaysOff,
  type DayOffKind,
  type NonSchoolRange,
} from "@/lib/nonSchoolDays";

// The one month calendar on every dashboard (PUBLIC_HOLIDAYS_SPEC.md 8 and 10, PR C1; it replaces MiniCalendar and
// CalendarCard). Days off are marked with an icon, a tint and a bar, in rose for a public holiday and slate for a school
// closure, and named for screen readers; class days (student and parent) keep their dot. A legend explains the marks,
// and the next three days off are listed below as plain text. The days come from the cached calendar query, so the
// calendar reads nothing itself. Styles: monthCalendar.css.

type ValuePiece = Date | null;
type Value = ValuePiece | [ValuePiece, ValuePiece];

const UPCOMING_COUNT = 3;
/** A range longer than this (a stored mistake) is marked only this far, so a bad doc can't stall the page. */
const MAX_MARKED_DAYS = 400;

/** The tile's date as "YYYY-MM-DD", read from its local date parts (react-calendar builds tiles at local midnight). */
const isoOfTile = (date: Date) =>
  isoFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate());

const KIND_TEXT: Record<DayOffKind, string> = {
  public: "Public holiday",
  closure: "School closed",
};

const SWATCH_CLS: Record<DayOffKind, string> = {
  public: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  closure: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
};

function datesText(r: NonSchoolRange): string {
  return r.start === r.end
    ? formatHolidayDate(r.start)
    : `${formatHolidayDate(r.start)} to ${formatHolidayDate(r.end)}`;
}

export default function MonthCalendar({
  hasClass,
  daysOff,
  id,
}: {
  /** When given (student and parent dashboards), class days get a dot and a "Class day" legend entry. */
  hasClass?: (date: Date) => boolean;
  daysOff: readonly NonSchoolRange[];
  id?: string;
}) {
  const [value, onChange] = useState<Value>(new Date());
  const dayOffOn = useMemo(() => {
    const byDate = new Map<string, NonSchoolRange>();
    for (const r of daysOff) {
      let iso = r.start;
      for (
        let n = 0;
        iso <= r.end && n < MAX_MARKED_DAYS;
        n++, iso = addDaysIso(iso, 1)
      ) {
        if (!byDate.has(iso)) byDate.set(iso, r);
      }
    }
    return (date: Date) => byDate.get(isoOfTile(date)) ?? null;
  }, [daysOff]);
  const upcoming = upcomingDaysOff(daysOff, todayIso(), UPCOMING_COUNT);

  return (
    <div id={id} className="bg-white dark:bg-gray-800 p-4 rounded-md h-full">
      <Calendar
        onChange={onChange}
        value={value}
        tileClassName={({ date, view }) => {
          if (view !== "month") return null;
          const off = dayOffOn(date);
          const classes = [
            hasClass?.(date) ? "has-class" : "",
            off ? `day-off day-off--${off.kind ?? "closure"}` : "",
          ].filter(Boolean);
          return classes.length > 0 ? classes.join(" ") : null;
        }}
        tileContent={({ date, view }) => {
          if (view !== "month") return null;
          const off = dayOffOn(date);
          return (
            <>
              {off && <DayOffIcon kind={off.kind} className="day-off-icon" />}
              {off && (
                <span className="sr-only">, {nonSchoolLabelInline(off)}</span>
              )}
              {hasClass?.(date) && <span className="sr-only">, has class</span>}
            </>
          );
        }}
      />

      <CalendarKey withClassDays={!!hasClass} />
      <UpcomingDaysOff upcoming={upcoming} />
    </div>
  );
}

/** The key under the calendar: one entry per mark. */
function CalendarKey({ withClassDays }: { withClassDays: boolean }) {
  return (
    <ul
      className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-gray-300"
      aria-label="Calendar key"
    >
      <li className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="inline-block h-3 w-3 rounded-sm bg-yellow-200 ring-1 ring-gray-300 dark:ring-gray-600"
        />
        Today
      </li>
      {withClassDays && (
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: "var(--brand-button-bg, #0284c7)" }}
          />
          Class day
        </li>
      )}
      {(["public", "closure"] as const).map((kind) => (
        <li key={kind} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`inline-flex h-4 w-4 items-center justify-center rounded-sm ${SWATCH_CLS[kind]}`}
          >
            <DayOffIcon kind={kind} className="h-3 w-3" />
          </span>
          {KIND_TEXT[kind]}
        </li>
      ))}
    </ul>
  );
}

/** The next days off, as plain text. */
function UpcomingDaysOff({
  upcoming,
}: {
  upcoming: readonly NonSchoolRange[];
}) {
  return (
    <>
      <h3 className="mt-4 text-sm font-semibold text-gray-700 dark:text-gray-200">
        Upcoming days off
      </h3>
      {upcoming.length === 0 ? (
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          No days off coming up.
        </p>
      ) : (
        <ul className="mt-1 space-y-1.5 text-sm text-gray-700 dark:text-gray-200">
          {upcoming.map((r) => (
            <li
              key={`${r.start}|${r.end}|${r.reason}`}
              className="flex items-start gap-2"
            >
              <span
                aria-hidden="true"
                className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded ${SWATCH_CLS[r.kind ?? "closure"]}`}
              >
                <DayOffIcon kind={r.kind} className="h-3.5 w-3.5" />
              </span>
              <span>
                {nonSchoolLabel(r)},{" "}
                <span className="whitespace-nowrap">{datesText(r)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
