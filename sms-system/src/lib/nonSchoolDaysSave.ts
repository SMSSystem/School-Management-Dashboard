// The holiday manager's reads and writes for one year or time block
// (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md, sections 6.3 and 7.4).
//
// Owns: the scope's whole list (turned-off days included), adding a day off or a gazette holiday, editing, turning on
// or off, deleting a day an admin added, and Refresh public holidays. Every write invalidates the `nonSchoolDays` and
// `terms` queries, which also refetches the manager's list.
// Each change may also mark terms whose attendance percentages now count different days (`flagTermIds`, H5 and H11):
// the flag is written in the change's own batch, so the two never disagree. Dismiss and a finished rebuild clear it.
// Doesn't own: the year and draft saves (academicCalendarSave.ts), or what Refresh adds (holidayRefresh.ts).
// firestore.rules backs up the delete rule (H9): a holiday from the rules has a `holidayKey` and can only be turned off.

import {
  deleteField,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type WriteBatch,
} from "firebase/firestore";
import { db, type NonSchoolDayDocument } from "@/lib/firebase";
import { queryClient } from "@/lib/queryClient";
import { termsQueryKey } from "@/lib/termsQuery";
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

function invalidate(institutionId: string) {
  void queryClient.invalidateQueries({
    queryKey: ["nonSchoolDays", institutionId],
  });
  void queryClient.invalidateQueries({
    queryKey: termsQueryKey(institutionId),
  });
}

/** Runs one change and its term flags in a single batch, then refreshes the cached lists. */
async function commitChange(
  institutionId: string,
  flagTermIds: string[],
  write: (batch: WriteBatch) => void,
): Promise<void> {
  const batch = writeBatch(db);
  write(batch);
  for (const id of flagTermIds)
    batch.update(institutionDoc(institutionId, "terms", id), {
      holidayRebuildPending: true,
    });
  await batch.commit();
  invalidate(institutionId);
}

/** Sets or clears the H11 flag on terms, for Dismiss and after a finished rebuild. */
export async function setRebuildPending(
  institutionId: string,
  termIds: string[],
  pending: boolean,
): Promise<void> {
  if (termIds.length === 0) return;
  const batch = writeBatch(db);
  for (const id of termIds)
    batch.update(institutionDoc(institutionId, "terms", id), {
      holidayRebuildPending: pending,
    });
  await batch.commit();
  void queryClient.invalidateQueries({
    queryKey: termsQueryKey(institutionId),
  });
}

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
  flagTermIds: string[] = [],
): Promise<void> {
  await commitChange(institutionId, flagTermIds, (batch) =>
    batch.set(doc(institutionCollection(institutionId, "nonSchoolDays")), {
      institutionId,
      academicYearId,
      type: input.type,
      ...datesOf(input),
      reason: input.reason.trim(),
      source: asPublicHoliday ? "public_holiday" : "institution_specific",
      isActive: true,
      createdAt: serverTimestamp(),
    }),
  );
}

/**
 * Changes a day's dates or name. A holiday from the rules is marked `editedByAdmin`, so Refresh leaves it alone, and
 * stays a single day. Switching between a single day and a range removes the fields of the other kind.
 */
export async function updateNonSchoolDay(
  day: StoredNonSchoolDay,
  input: DayOffInput,
  flagTermIds: string[] = [],
): Promise<void> {
  const single = input.type === "single" || !!day.holidayKey;
  await commitChange(day.institutionId, flagTermIds, (batch) =>
    batch.update(institutionDoc(day.institutionId, "nonSchoolDays", day.id), {
      type: single ? "single" : "range",
      ...(single
        ? {
            date: input.date,
            startDate: deleteField(),
            endDate: deleteField(),
          }
        : {
            date: deleteField(),
            startDate: input.startDate,
            endDate: input.endDate,
          }),
      reason: input.reason.trim(),
      ...(day.holidayKey ? { editedByAdmin: true } : {}),
    }),
  );
}

export async function setNonSchoolDayActive(
  day: StoredNonSchoolDay,
  isActive: boolean,
  flagTermIds: string[] = [],
): Promise<void> {
  await commitChange(day.institutionId, flagTermIds, (batch) =>
    batch.update(institutionDoc(day.institutionId, "nonSchoolDays", day.id), {
      isActive,
    }),
  );
}

/** Only days an admin added (no `holidayKey`); a holiday from the rules is turned off instead (H9). */
export async function deleteNonSchoolDay(
  day: StoredNonSchoolDay,
  flagTermIds: string[] = [],
): Promise<void> {
  if (day.holidayKey)
    throw new Error(
      "A public holiday from the rules can be turned off, not deleted.",
    );
  await commitChange(day.institutionId, flagTermIds, (batch) =>
    batch.delete(institutionDoc(day.institutionId, "nonSchoolDays", day.id)),
  );
}

/**
 * Adds the scope's missing public holidays under their fixed ids and turns off the old weekend entries they replace
 * (H10), in one batch. Returns what it did, for the manager's report. Nothing is written when nothing is missing.
 */
export async function refreshPublicHolidays(
  institutionId: string,
  scope: RefreshScope,
  days: StoredNonSchoolDay[],
  flagTermIds: string[] = [],
): Promise<RefreshPlan> {
  const plan = planHolidayRefresh(scope, days);
  if (plan.add.length === 0 && plan.turnOff.length === 0) return plan;
  await commitChange(institutionId, flagTermIds, (batch) => {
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
  });
  return plan;
}
