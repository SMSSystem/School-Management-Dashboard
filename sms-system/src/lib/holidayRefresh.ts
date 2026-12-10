// What "Refresh public holidays" changes in one year or time block
// (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md, sections 6.3 and 7.4, decisions H9 and H10).
//
// Owns: the plan, worked out from the docs already loaded, so the manager can also tell an existing school that
// something is missing without another read.
//   - A holiday is present when a doc has its fixed id, active or not (H9: a holiday the school turned off stays off),
//     or when an older public-holiday doc sits on its observed date. Older docs are matched by date, never by name,
//     because the rules renamed "National Heroes Day" to "National Heroes' Day".
//   - A holiday a weekend rule moved is added on its Monday, and an older entry on the weekend date is turned off
//     (H10), unless an admin edited it, in which case it counts as the school's own choice and nothing is added.
// Doesn't own: writing the plan (nonSchoolDaysSave.ts). Pure, with no Firebase imports.

import {
  publicHolidaysBetween,
  type HolidayKey,
  type PublicHoliday,
} from "./publicHolidays";
import { publicHolidayDocId } from "./publicHolidayDocs";

export type RefreshScope = {
  academicYearId: string;
  startDate: string;
  endDate: string;
};

/** The parts of a stored non-school day the plan reads. */
export type StoredDay = {
  id: string;
  type?: "single" | "range";
  date?: string;
  reason?: string;
  source?: string;
  isActive?: boolean;
  holidayKey?: HolidayKey;
  editedByAdmin?: boolean;
};

export type RefreshPlan = {
  add: PublicHoliday[];
  /** Older weekend entries for holidays the rules move to a Monday. */
  turnOff: { id: string; date: string; reason: string }[];
};

const isPublicSingle = (d: StoredDay) =>
  d.source === "public_holiday" && d.type === "single" && !!d.date;

export function planHolidayRefresh(
  scope: RefreshScope,
  docs: StoredDay[],
): RefreshPlan {
  const ids = new Set(docs.map((d) => d.id));
  const plan: RefreshPlan = { add: [], turnOff: [] };
  for (const h of publicHolidaysBetween(scope.startDate, scope.endDate)) {
    if (
      ids.has(publicHolidayDocId(scope.academicYearId, h.key, h.statutoryDate))
    )
      continue;
    const onObserved = docs.some(
      (d) => isPublicSingle(d) && d.date === h.observedDate,
    );
    const onWeekend = h.moved
      ? docs.filter((d) => isPublicSingle(d) && d.date === h.statutoryDate)
      : [];
    if (onObserved || onWeekend.some((d) => d.editedByAdmin)) continue;
    plan.add.push(h);
    for (const d of onWeekend)
      if (d.isActive)
        plan.turnOff.push({
          id: d.id,
          date: d.date as string,
          reason: d.reason ?? h.name,
        });
  }
  return plan;
}
