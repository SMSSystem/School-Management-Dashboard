// The reads behind the register warning (H6) and the rebuild notice (H5, H11)
// (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md 5 and 7.4).
//
// Owns: whether registers exist on given dates, and which terms have any general register. Each check is a
// single-field equality query with limit(1), so it costs one read and needs no composite index.
// Doesn't own: which dates or terms to ask about (holidayAttendanceLogic.ts), or the writes (nonSchoolDaysSave.ts).
// Only general registers decide H5: attendance summaries are rebuilt from them alone (owner, 2026-12-10).

import { getDocs, limit, query, where } from "firebase/firestore";
import { institutionCollection } from "@/lib/paths";

async function hasAny(
  institutionId: string,
  collection: "generalAttendance" | "subjectAttendance",
  field: string,
  value: string,
): Promise<boolean> {
  const snap = await getDocs(
    query(
      institutionCollection(institutionId, collection),
      where(field, "==", value),
      limit(1),
    ),
  );
  return !snap.empty;
}

/** The dates with a saved general or subject register: one read a date, two when no general register is found. */
export async function datesWithRegisters(
  institutionId: string,
  dates: string[],
): Promise<string[]> {
  const found = await Promise.all(
    dates.map(
      async (d) =>
        (await hasAny(institutionId, "generalAttendance", "date", d)) ||
        (await hasAny(institutionId, "subjectAttendance", "sessionDate", d)),
    ),
  );
  return dates.filter((_, i) => found[i]);
}

/** The ids of the terms that have at least one general register: one read a term. */
export async function termsNeedingRebuild(
  institutionId: string,
  termIds: string[],
): Promise<string[]> {
  const found = await Promise.all(
    termIds.map((id) =>
      hasAny(institutionId, "generalAttendance", "termId", id),
    ),
  );
  return termIds.filter((_, i) => found[i]);
}
