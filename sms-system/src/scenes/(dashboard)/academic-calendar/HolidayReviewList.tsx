import { useId, useState } from "react";
import { Pencil } from "lucide-react";
import {
  validateAddedHoliday,
  type WizardHoliday,
} from "@/lib/academicCalendarLogic";
import { boxingDayOnSunday } from "@/lib/publicHolidays";
import { DateInput, Label, TextInput } from "./CalendarFields";
import type { HolidayReview } from "./useHolidayReview";

// The public holidays inside a year's or a time block's dates, for the admin to tick or untick one by one before saving
// (PUBLIC_HOLIDAYS_SPEC.md, sections 7.1 and 7.3). Shared by the year wizard's step 4 and both time-block forms; the
// state lives in useHolidayReview. A Gazette day can be added by hand. A Gazette range read back from a draft can be
// ticked or unticked here, and its dates changed in the holiday manager once the year is active.

// "26 Dec 2026", or "Sun 23 May 2027" with the weekday (en-JM would put a comma after it).
function holidayDate(iso: string, weekday = false): string {
  const at = new Date(iso + "T12:00:00Z");
  const date = at.toLocaleDateString("en-JM", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return weekday
    ? `${at.toLocaleDateString("en-JM", { weekday: "short", timeZone: "UTC" })} ${date}`
    : date;
}

// The holiday's name, labelling its tick box, with the date the Act names when a weekend rule moved it, and the
// Gazette hint on a year when Boxing Day falls on a Sunday (PUBLIC_HOLIDAYS_SPEC.md, sections 4.1 and 7.1).
function HolidayLabel({ holiday: h }: { holiday: WizardHoliday }) {
  const sundayBoxingDay =
    h.key === "boxing_day" && boxingDayOnSunday(Number(h.isoDate.slice(0, 4)));
  return (
    <span className="flex-1 min-w-0 text-sm text-gray-900 dark:text-gray-100">
      <label
        htmlFor={`tour-academic-calendar-holiday-${h.id}`}
        className="cursor-pointer"
      >
        {h.name}
      </label>
      {h.statutoryDate && (
        <span className="block text-xs text-gray-500 dark:text-gray-400">
          Statutory date: {holidayDate(h.statutoryDate, true)}. Moved by the
          weekend rule.
        </span>
      )}
      {sundayBoxingDay && (
        <span className="block text-xs text-gray-500 dark:text-gray-400">
          Boxing Day falls on a Sunday this year. If the Minister appoints
          Monday 27 December, add it below with Add a holiday.
        </span>
      )}
    </span>
  );
}

function HolidayDates({
  holiday: h,
  review,
  minDate,
  maxDate,
}: {
  holiday: WizardHoliday;
  review: HolidayReview;
  minDate: string;
  maxDate: string;
}) {
  if (h.endDate) {
    return (
      <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
        {holidayDate(h.isoDate)} – {holidayDate(h.endDate)}
      </span>
    );
  }
  if (review.editingId === h.id) {
    return (
      <>
        <DateInput
          value={h.isoDate}
          onChange={(v) => review.editDate(h.id, v)}
          min={minDate}
          max={maxDate}
        />
        <button
          type="button"
          onClick={() => review.setEditingId(null)}
          className="text-xs text-sky-600 hover:underline"
        >
          Done
        </button>
      </>
    );
  }
  return (
    <>
      <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
        {holidayDate(h.isoDate)}
      </span>
      <button
        type="button"
        onClick={() => review.setEditingId(h.id)}
        title="Edit date"
        aria-label={`Edit date for ${h.name}`}
        className="text-gray-400 hover:text-sky-500 dark:text-gray-500 dark:hover:text-sky-400"
      >
        <Pencil size={14} />
      </button>
    </>
  );
}

// A public holiday the Minister appointed in the Gazette: a name and one date inside the year or block.
function AddHolidayRow({
  review,
  minDate,
  maxDate,
}: {
  review: HolidayReview;
  minDate: string;
  maxDate: string;
}) {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  function add() {
    const invalid = validateAddedHoliday(name, date, minDate, maxDate);
    setError(invalid);
    if (invalid) return;
    review.add(name, date);
    setName("");
    setDate("");
  }
  return (
    <fieldset className="mt-4 rounded-md border border-dashed border-gray-300 dark:border-gray-700 p-3">
      <legend className="px-1 text-sm font-medium text-gray-700 dark:text-gray-200">
        Add a holiday
      </legend>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
        For a public holiday the Minister appoints in the Gazette.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="sm:flex-1">
          <Label>
            Holiday name
            <TextInput value={name} onChange={setName} maxLength={100} />
          </Label>
        </div>
        <Label>
          Holiday date
          <DateInput
            value={date}
            onChange={setDate}
            min={minDate}
            max={maxDate}
          />
        </Label>
        <button
          type="button"
          onClick={add}
          aria-describedby={error ? errorId : undefined}
          className="min-h-11 rounded-md border border-sky-500 px-4 text-sm font-semibold text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-900/20"
        >
          Add
        </button>
      </div>
      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-2 text-xs text-red-600 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function HolidayReviewList({
  review,
  minDate,
  maxDate,
}: {
  review: HolidayReview;
  minDate: string;
  maxDate: string;
}) {
  return (
    <>
      {review.holidays.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          No public holidays fall inside these dates.
        </p>
      )}
      <div className="flex flex-col gap-2">
        {review.holidays.map((h) => (
          <div
            key={h.id}
            className={`flex flex-wrap items-center gap-3 rounded-md border p-3 ${
              h.interacted
                ? "border-gray-200 dark:border-gray-700"
                : "border-amber-300 dark:border-amber-600 bg-amber-50 dark:bg-amber-900/10"
            }`}
          >
            <input
              id={`tour-academic-calendar-holiday-${h.id}`}
              type="checkbox"
              checked={h.confirmed}
              onChange={() => review.toggle(h.id)}
              className="h-4 w-4 rounded border-gray-300 text-sky-500 cursor-pointer"
            />
            <HolidayLabel holiday={h} />
            <HolidayDates
              holiday={h}
              review={review}
              minDate={minDate}
              maxDate={maxDate}
            />
            {!h.interacted && (
              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                Review
              </span>
            )}
          </div>
        ))}
      </div>
      <AddHolidayRow review={review} minDate={minDate} maxDate={maxDate} />
    </>
  );
}

/** The holiday section of both time-block forms: the list once the dates are set, or a line saying what it waits for. */
export function BlockHolidays({
  review,
  ready,
  startDate,
  endDate,
}: {
  review: HolidayReview;
  ready: boolean;
  startDate: string;
  endDate: string;
}) {
  return (
    <section
      aria-labelledby="block-holidays-heading"
      className="flex flex-col gap-2"
    >
      <h3
        id="block-holidays-heading"
        className="text-sm font-medium text-gray-700 dark:text-gray-200"
      >
        Public holidays
      </h3>
      {ready ? (
        <>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Tick each holiday this block takes off and untick the rest. Unticked
            holidays are school days. You can change them later from Days off.
          </p>
          <HolidayReviewList
            review={review}
            minDate={startDate}
            maxDate={endDate}
          />
        </>
      ) : (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Set the start date and length to see the public holidays inside them.
        </p>
      )}
    </section>
  );
}
