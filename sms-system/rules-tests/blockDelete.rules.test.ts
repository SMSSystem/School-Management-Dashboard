import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  query,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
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
import { BLOCK_USE_KINDS } from "../src/lib/blockUse";

// Deleting a custom time block's term (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md SC21, SC24, SC27): the term,
// the year doc and every day off go in one batch. A holiday from the rules (holidayKey) may be deleted only when its
// year is gone after the same write; while the year exists, H9 still holds.

const yearPath = `institutions/${INST}/academicYears/y1`;
const termPath = `institutions/${INST}/terms/t1`;
const dayPath = (id: string) => `institutions/${INST}/nonSchoolDays/${id}`;
const RULE_HOLIDAYS = 25;
const ADDED_DAYS = 5;

function ruleHoliday(i: number) {
  return {
    institutionId: INST,
    academicYearId: "y1",
    type: "single",
    date: `2026-11-${String(i + 1).padStart(2, "0")}`,
    reason: `Holiday ${i}`,
    source: "public_holiday",
    isActive: true,
    holidayKey: `key${i}`,
  };
}

function addedDay(i: number) {
  return {
    institutionId: INST,
    academicYearId: "y1",
    type: "single",
    date: `2026-12-${String(i + 1).padStart(2, "0")}`,
    reason: `Closure ${i}`,
    source: "institution_specific",
    isActive: true,
  };
}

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
      endDate: "2026-12-18",
      status: "active",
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
    for (let i = 0; i < RULE_HOLIDAYS; i += 1)
      await setDoc(doc(db, dayPath(`ph${i}`)), ruleHoliday(i));
    for (let i = 0; i < ADDED_DAYS; i += 1)
      await setDoc(doc(db, dayPath(`added${i}`)), addedDay(i));
  });
});

/** The batch deleteBlockTerm writes: the term, the year and every day off. */
function deleteBlock(uid: string, withYear = true) {
  const db = as(uid);
  const batch = writeBatch(db);
  batch.delete(doc(db, termPath));
  if (withYear) batch.delete(doc(db, yearPath));
  for (let i = 0; i < RULE_HOLIDAYS; i += 1)
    batch.delete(doc(db, dayPath(`ph${i}`)));
  for (let i = 0; i < ADDED_DAYS; i += 1)
    batch.delete(doc(db, dayPath(`added${i}`)));
  return batch.commit();
}

describe("deleting a custom time block's term", () => {
  it("lets the institution admin delete the term, the year and all its days off in one batch", async () => {
    await assertSucceeds(deleteBlock("admin"));
  });

  it("refuses the batch when the year stays, because of the rule holidays (H9)", async () => {
    await assertFails(deleteBlock("admin", false));
  });

  it("refuses everyone else: teachers, spectators and another school's admin", async () => {
    for (const uid of ["teacherA", "seniorSame", "spectator", "outsiderAdmin"])
      await assertFails(deleteBlock(uid));
  });
});

describe("deleting one day off", () => {
  it("still refuses a rule holiday on its own while its year exists (H9)", async () => {
    await assertFails(deleteDoc(doc(as("admin"), dayPath("ph0"))));
  });

  it("allows a rule holiday whose year is already gone", async () => {
    await seed(async (db) => {
      await setDoc(doc(db, dayPath("orphan")), {
        ...ruleHoliday(0),
        academicYearId: "gone",
      });
    });
    await assertSucceeds(deleteDoc(doc(as("admin"), dayPath("orphan"))));
  });

  it("still refuses a rule holiday with no year named", async () => {
    await seed(async (db) => {
      const noYear: Record<string, unknown> = { ...ruleHoliday(0) };
      delete noYear.academicYearId;
      await setDoc(doc(db, dayPath("noYear")), noYear);
    });
    await assertFails(deleteDoc(doc(as("admin"), dayPath("noYear"))));
  });

  it("allows a day an admin added, as before", async () => {
    await assertSucceeds(deleteDoc(doc(as("admin"), dayPath("added0"))));
  });
});

describe("checking what uses the block (SC27)", () => {
  it("lets the institution admin count every kind by the term or the year", async () => {
    const db = as("admin");
    for (const kind of BLOCK_USE_KINDS) {
      const id = kind.field === "termId" ? "t1" : "y1";
      await assertSucceeds(
        getCountFromServer(
          query(
            collection(db, `institutions/${INST}/${kind.collection}`),
            where(kind.field, "==", id),
          ),
        ),
      );
    }
  });

  it("lets the institution admin count the terms of the block's year", async () => {
    await assertSucceeds(
      getCountFromServer(
        query(
          collection(as("admin"), `institutions/${INST}/terms`),
          where("academicYearId", "==", "y1"),
        ),
      ),
    );
  });

  it("refuses a teacher's count of report card comments, as for any read of them", async () => {
    await assertFails(
      getCountFromServer(
        query(
          collection(as("teacherA"), `institutions/${INST}/reportCardComments`),
          where("academicYearId", "==", "y1"),
        ),
      ),
    );
  });
});
