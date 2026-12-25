import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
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

// SMS-157 (ISSUES_AND_GAPS item 97): after a time block's year is deleted, the app drops it from the school's public
// registration list with one merge write of `openTimeBlocks`, `updatedAt` and `updatedBy`
// (src/lib/registrationDirectorySync.ts). The school's admin may send it; a teacher may not.

const path = `registration_directory/${INST}`;
const block = (id: string) => ({
  academicYearId: id,
  name: id,
  startDate: "2026-09-01",
  endDate: "2026-12-18",
});

beforeAll(async () => {
  await startEnv();
});
afterAll(stopEnv);
beforeEach(async () => {
  await resetAndSeedUsers();
  await seed(async (db) => {
    await setDoc(doc(db, path), {
      name: "School",
      acceptingRegistrations: true,
      openTimeBlocks: [block("y1"), block("y2")],
    });
  });
});

const dropWrite = (uid: string) =>
  setDoc(
    doc(as(uid), path),
    {
      openTimeBlocks: [block("y2")],
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    },
    { merge: true },
  );

describe("dropping a deleted block from the registration list (SMS-157)", () => {
  it("lets the school's admin send the merge write", async () => {
    await assertSucceeds(dropWrite("admin"));
  });

  it("refuses a teacher", async () => {
    await assertFails(dropWrite("teacherA"));
  });
});
