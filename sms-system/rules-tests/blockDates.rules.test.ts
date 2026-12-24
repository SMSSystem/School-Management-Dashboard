import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { collection, doc, setDoc, writeBatch } from "firebase/firestore";
import {
  INST,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seed,
  startEnv,
  stopEnv,
} from "./helpers";
import { buildAuditEntry } from "../src/lib/auditEntry";

// Editing a custom time block's dates (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md 6.1 and 5.5): the year doc,
// the term doc and the "time_block_dates_edit" Audit Log entry go in one batch, which only the school's
// institution admin may write.

const yearPath = `institutions/${INST}/academicYears/y1`;
const termPath = `institutions/${INST}/terms/t1`;

beforeAll(async () => {
  await startEnv();
});
afterAll(stopEnv);
beforeEach(async () => {
  await resetAndSeedUsers();
  await seed(async (db) => {
    await setDoc(doc(db, yearPath), {
      institutionId: INST,
      name: "Block A",
      startDate: "2026-10-05",
      endDate: "2026-12-14",
      status: "active",
      schoolWeekDays: [1, 2, 3, 4, 5],
    });
    await setDoc(doc(db, termPath), {
      institutionId: INST,
      academicYearId: "y1",
      termNumber: 1,
      name: "Block A",
      startDate: "2026-10-05",
      endDate: "2026-12-18",
      status: "active",
    });
  });
});

const entry = (uid: string) =>
  buildAuditEntry({
    institutionId: INST,
    eventType: "time_block_dates_edit",
    detail: "Block A: 5 Oct–14 Dec 2026 → 5 Oct–18 Dec 2026",
    targetUid: "t1",
    targetName: "Block A",
    performedBy: uid,
    performedByName: uid,
  });

/** The batch saveBlockDates writes: both docs with the same dates, and the Audit Log entry. */
function saveBlock(uid: string, endDate = "2026-12-18") {
  const db = as(uid);
  const batch = writeBatch(db);
  batch.update(doc(db, yearPath), { startDate: "2026-10-05", endDate });
  batch.update(doc(db, termPath), {
    startDate: "2026-10-05",
    endDate,
    status: "active",
  });
  batch.set(doc(collection(db, `institutions/${INST}/audit_log`)), entry(uid));
  return batch.commit();
}

describe("saving a time block's dates", () => {
  it("lets the institution admin save both docs and the Audit Log entry together", async () => {
    await assertSucceeds(saveBlock("admin"));
  });

  it("refuses an end before the start, as for any term", async () => {
    await assertFails(saveBlock("admin", "2026-10-01"));
  });

  it("refuses everyone else: teachers, spectators and another school's admin", async () => {
    for (const uid of ["teacherA", "seniorSame", "spectator", "outsiderAdmin"])
      await assertFails(saveBlock(uid));
  });

  it("refuses the event from a teacher even on its own (admin-only)", async () => {
    const db = as("teacherA");
    await assertFails(
      setDoc(
        doc(collection(db, `institutions/${INST}/audit_log`)),
        entry("teacherA"),
      ),
    );
  });
});
