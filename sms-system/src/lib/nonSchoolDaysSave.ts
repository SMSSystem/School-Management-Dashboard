// The holiday manager's reads and writes for one year or time block
// (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md, sections 6.3 and 7.4).
//
// Owns: the scope's whole list (turned-off days included), adding a day off or a gazette holiday, editing, turning on
// or off, deleting a day an admin added, and Refresh public holidays. Every write invalidates the `nonSchoolDays`
// queries, which also refetches the manager's list.
// Doesn't own: the year and draft saves (academicCalendarSave.ts), or what Refresh adds (holidayRefresh.ts).
// firestore.rules backs up the delete rule (H9): a holiday from the rules has a `holidayKey` and can only be turned off.

import {
  addDoc,
  deleteDoc,
  deleteField,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db, type NonSchoolDayDocument } from "@/lib/firebase";
import { queryClient } from "@/lib/queryClient";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import {
  planHolidayRefresh,
  type RefreshPlan,
  type RefreshScope,
} from "@/lib/holidayRefresh";
import {
  publicHolidayDocId,
  publicHolidayFields,
} from "@/lib/publicHolidayDocs";
import type { CustomNSD } from "@/lib/academicCalendarLogic";

export type StoredNonSchoolDay = NonSchoolDayDocument & { id: string };

/** What the add and edit forms send: a single date or a range, and the name. */
export type DayOffInput = Omit<CustomNSD, "id">;

const invalidate = (institutionId: string) =>
  queryClient.invalidateQueries({ queryKey: ["nonSchoolDays", institutionId] });

/** Every non-school day of one year or block, active or not, so the manager can turn one back on. */
export async function fetchScopeDays(
  institutionId: string,
  academicYearId: string,
): Promise<StoredNonSchoolDay[]> {
  const snap = await getDocs(
    query(
      institutionCollection(institutionId, "nonSchoolDays"),
      where("academicYearId", "==", academicYearId),
    ),
  );
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as NonSchoolDayDocument),
  }));
}

const datesOf = (n: DayOffInput) =>
  n.type === "single"
    ? { date: n.date }
    : { startDate: n.startDate, endDate: n.endDate };

/**
 * A day off added by hand: a school closure, or (spec S-4) a public holiday the Minister appointed in the Gazette.
 * Neither has a `holidayKey`, so either can be deleted later.
 */
export async function addNonSchoolDay(
  institutionId: string,
  academicYearId: string,
  input: DayOffInput,
  asPublicHoliday = false,
): Promise<void> {
  await addDoc(institutionCollection(institutionId, "nonSchoolDays"), {
    institutionId,
    academicYearId,
    type: input.type,
    ...datesOf(input),
    reason: input.reason.trim(),
    source: asPublicHoliday ? "public_holiday" : "institution_specific",
    isActive: true,
    createdAt: serverTimestamp(),
  });
  invalidate(institutionId);
}

/**
 * Changes a day's dates or name. A holiday from the rules is marked `editedByAdmin`, so Refresh leaves it alone, and
 * stays a single day. Switching between a single day and a range removes the fields of the other kind.
 */
export async function updateNonSchoolDay(
  day: StoredNonSchoolDay,
  input: DayOffInput,
): Promise<void> {
  const single = input.type === "single" || !!day.holidayKey;
  await updateDoc(institutionDoc(day.institutionId, "nonSchoolDays", day.id), {
    type: single ? "single" : "range",
    ...(single
      ? { date: input.date, startDate: deleteField(), endDate: deleteField() }
      : {
          date: deleteField(),
          startDate: input.startDate,
          endDate: input.endDate,
        }),
    reason: input.reason.trim(),
    ...(day.holidayKey ? { editedByAdmin: true } : {}),
  });
  invalidate(day.institutionId);
}

export async function setNonSchoolDayActive(
  day: StoredNonSchoolDay,
  isActive: boolean,
): Promise<void> {
  await updateDoc(institutionDoc(day.institutionId, "nonSchoolDays", day.id), {
    isActive,
  });
  invalidate(day.institutionId);
}

/** Only days an admin added (no `holidayKey`); a holiday from the rules is turned off instead (H9). */
export async function deleteNonSchoolDay(
  day: StoredNonSchoolDay,
): Promise<void> {
  if (day.holidayKey)
    throw new Error(
      "A public holiday from the rules can be turned off, not deleted.",
    );
  await deleteDoc(institutionDoc(day.institutionId, "nonSchoolDays", day.id));
  invalidate(day.institutionId);
}

/**
 * Adds the scope's missing public holidays under their fixed ids and turns off the old weekend entries they replace
 * (H10), in one batch. Returns what it did, for the manager's report. Nothing is written when nothing is missing.
 */
export async function refreshPublicHolidays(
  institutionId: string,
  scope: RefreshScope,
  days: StoredNonSchoolDay[],
): Promise<RefreshPlan> {
  const plan = planHolidayRefresh(scope, days);
  if (plan.add.length === 0 && plan.turnOff.length === 0) return plan;
  const batch = writeBatch(db);
  for (const h of plan.add) {
    batch.set(
      institutionDoc(
        institutionId,
        "nonSchoolDays",
        publicHolidayDocId(scope.academicYearId, h.key, h.statutoryDate),
      ),
      {
        institutionId,
        academicYearId: scope.academicYearId,
        ...publicHolidayFields(h),
        createdAt: serverTimestamp(),
      },
    );
  }
  for (const t of plan.turnOff)
    batch.update(institutionDoc(institutionId, "nonSchoolDays", t.id), {
      isActive: false,
    });
  await batch.commit();
  invalidate(institutionId);
  return plan;
}
