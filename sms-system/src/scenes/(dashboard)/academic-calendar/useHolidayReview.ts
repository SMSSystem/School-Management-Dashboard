import { useState } from "react";
import {
  addHolidayRow,
  regenerateHolidayRows,
  setHolidayRowDate,
  toggleHolidayRow,
  type WizardHoliday,
} from "@/lib/academicCalendarLogic";

// The state behind one HolidayReviewList: the rows, the row whose date is open for editing, and the three changes an
// admin can make. Shared by the year wizard and both time-block forms (PUBLIC_HOLIDAYS_SPEC.md, sections 7.1 and 7.3).
export function useHolidayReview() {
  const [holidays, setRows] = useState<WizardHoliday[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  return {
    holidays,
    editingId,
    setEditingId,
    /** Start again from these rows, with no date open (new dates, or a draft read back). */
    reset(rows: WizardHoliday[]) {
      setRows(rows);
      setEditingId(null);
    },
    /** New dates: the rules' holidays again, keeping Gazette and added days that still fall inside them. */
    regenerate(start: string, end: string) {
      setRows((prev) => regenerateHolidayRows(prev, start, end));
      setEditingId(null);
    },
    toggle: (id: number) => setRows((prev) => toggleHolidayRow(prev, id)),
    editDate: (id: number, isoDate: string) =>
      setRows((prev) => setHolidayRowDate(prev, id, isoDate)),
    add: (name: string, isoDate: string) =>
      setRows((prev) => addHolidayRow(prev, name, isoDate)),
  };
}

export type HolidayReview = ReturnType<typeof useHolidayReview>;

/**
 * A time block's holidays (spec H3): the public holidays inside its dates, listed again whenever the dates change
 * (keeping Gazette days added that still fall inside them). `ready` is false, and the list hidden, while the dates are
 * incomplete; the rows wait unchanged.
 */
export function useBlockHolidayReview(startDate: string, endDate: string) {
  const review = useHolidayReview();
  const rangeKey =
    startDate && endDate && endDate > startDate
      ? `${startDate}|${endDate}`
      : "";
  const [listedFor, setListedFor] = useState("");
  if (rangeKey !== listedFor) {
    // Adjusting state while rendering, as React documents for state that follows props: no effect, no extra paint.
    setListedFor(rangeKey);
    if (rangeKey) review.regenerate(startDate, endDate);
  }
  return { review, ready: rangeKey !== "" };
}
