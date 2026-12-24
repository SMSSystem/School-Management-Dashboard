import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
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

// A school's days off (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md 6.4 and 14): only the school's administrator
// writes them, every write has the fields the app writes and no others, and a holiday from the rules can be turned off
// but never deleted (H9).

const path = (id: string) => `institutions/${INST}/nonSchoolDays/${id}`;

const holiday = (over: Record<string, unknown> = {}) => ({
  institutionId: INST,
  academicYearId: "y1",
  type: "single",
  date: "2027-05-24",
  reason: "National Labour Day (observed)",
  source: "public_holiday",
  isActive: true,
  holidayKey: "labour_day",
  statutoryDate: "2027-05-23",
  createdAt: serverTimestamp(),
  ...over,
});

const closure = (over: Record<string, unknown> = {}) => ({
  institutionId: INST,
  academicYearId: "y1",
  type: "range",
  startDate: "2026-12-21",
  endDate: "2027-01-04",
  reason: "Christmas break",
  source: "institution_specific",
  isActive: true,
  createdAt: serverTimestamp(),
  ...over,
});

beforeAll(async () => {
  await startEnv();
});
afterAll(stopEnv);
beforeEach(async () => {
  await resetAndSeedUsers();
  await seed(async (db) => {
    // The days' year exists, as in real data: a holiday from the rules may be deleted only once it is gone (SC24).
    await setDoc(doc(db, `institutions/${INST}/academicYears/y1`), {
      institutionId: INST,
      name: "2026-2027",
      status: "active",
    });
    await setDoc(doc(db, path("ph_y1_2027_labour_day")), holiday());
    await setDoc(doc(db, path("closure1")), closure());
  });
});

/** The doc without some fields (Firestore refuses `undefined` values). */
const without = (d: Record<string, unknown>, ...keys: string[]) =>
  Object.fromEntries(Object.entries(d).filter(([k]) => !keys.includes(k)));

const create = (uid: string, id: string, data: Record<string, unknown>) =>
  setDoc(doc(as(uid), path(id)), data);

describe("adding a day off", () => {
  it("accepts a holiday from the rules and a closure from the administrator", async () => {
    await assertSucceeds(
      create(
        "admin",
        "ph_y1_2026_heroes_day",
        without(
          holiday({ date: "2026-10-19", holidayKey: "heroes_day" }),
          "statutoryDate",
        ),
      ),
    );
    await assertSucceeds(create("admin", "new", closure()));
  });

  it("accepts a gazette holiday, with no key", async () => {
    const gazette = without(
      holiday({ date: "2027-03-01", reason: "Gazette day" }),
      "holidayKey",
      "statutoryDate",
    );
    await assertSucceeds(create("admin", "gazette", gazette));
  });

  it("refuses a bad source, a bad date, a missing date and a range without an end", async () => {
    await assertFails(create("admin", "x1", holiday({ source: "national" })));
    await assertFails(create("admin", "x2", holiday({ date: "24/05/2027" })));
    await assertFails(create("admin", "x3", without(holiday(), "date")));
    await assertFails(create("admin", "x4", without(closure(), "endDate")));
  });

  it("refuses an empty name and one of 101 characters", async () => {
    await assertFails(create("admin", "x5", closure({ reason: "" })));
    await assertFails(
      create("admin", "x6", closure({ reason: "a".repeat(101) })),
    );
    await assertSucceeds(
      create("admin", "x7", closure({ reason: "a".repeat(100) })),
    );
  });

  it("refuses a field the app never writes, and wrong types", async () => {
    await assertFails(create("admin", "x8", closure({ colour: "red" })));
    await assertFails(create("admin", "x9", closure({ isActive: "yes" })));
    await assertFails(
      create("admin", "x10", holiday({ editedByAdmin: "yes" })),
    );
    await assertFails(
      create("admin", "x11", holiday({ holidayKey: "k".repeat(33) })),
    );
    await assertFails(
      create("admin", "x12", holiday({ statutoryDate: "May 23" })),
    );
  });

  it("refuses teachers, the spectator and another school", async () => {
    for (const uid of [
      "teacherA",
      "seniorSame",
      "spectator",
      "studentA",
      "parentA",
      "outsiderAdmin",
    ])
      await assertFails(create(uid, `by-${uid}`, closure()));
  });
});

describe("changing a day off", () => {
  const update = (uid: string, id: string, data: Record<string, unknown>) =>
    updateDoc(doc(as(uid), path(id)), data);

  it("lets the administrator turn a holiday off and back on", async () => {
    await assertSucceeds(
      update("admin", "ph_y1_2027_labour_day", { isActive: false }),
    );
    await assertSucceeds(
      update("admin", "ph_y1_2027_labour_day", { isActive: true }),
    );
  });

  it("lets the administrator edit a holiday and mark it edited", async () => {
    await assertSucceeds(
      update("admin", "ph_y1_2027_labour_day", {
        date: "2027-05-25",
        editedByAdmin: true,
      }),
    );
  });

  it("refuses to change or drop a holiday's key, so it can never be made deletable", async () => {
    await assertFails(
      update("admin", "ph_y1_2027_labour_day", { holidayKey: "christmas" }),
    );
    await assertFails(
      update("admin", "ph_y1_2027_labour_day", { holidayKey: deleteField() }),
    );
    await assertFails(update("admin", "closure1", { holidayKey: "christmas" }));
  });

  it("refuses an update that leaves a bad doc", async () => {
    await assertFails(update("admin", "closure1", { reason: "" }));
    await assertFails(update("admin", "closure1", { colour: "red" }));
  });

  it("refuses the spectator and teachers", async () => {
    for (const uid of ["spectator", "teacherA", "outsiderAdmin"])
      await assertFails(update(uid, "closure1", { isActive: false }));
  });
});

describe("a draft save rewriting a holiday", () => {
  it("may overwrite a holiday from the rules at its fixed id, turned off", async () => {
    await assertSucceeds(
      create("admin", "ph_y1_2027_labour_day", holiday({ isActive: false })),
    );
  });

  it("may not overwrite it without its key", async () => {
    await assertFails(
      create(
        "admin",
        "ph_y1_2027_labour_day",
        without(holiday(), "holidayKey", "statutoryDate"),
      ),
    );
  });
});

describe("deleting a day off", () => {
  it("refuses to delete a holiday from the rules (H9)", async () => {
    await assertFails(
      deleteDoc(doc(as("admin"), path("ph_y1_2027_labour_day"))),
    );
  });

  it("lets the administrator delete a day added by hand", async () => {
    await assertSucceeds(deleteDoc(doc(as("admin"), path("closure1"))));
  });

  it("refuses the spectator, teachers and another school", async () => {
    for (const uid of ["spectator", "teacherA", "outsiderAdmin"])
      await assertFails(deleteDoc(doc(as(uid), path("closure1"))));
  });
});

describe("reading days off", () => {
  it("lets everyone in the school read them", async () => {
    for (const uid of ["admin", "spectator", "teacherA", "studentA", "parentA"])
      await assertSucceeds(getDoc(doc(as(uid), path("closure1"))));
    await assertFails(getDoc(doc(as("outsiderAdmin"), path("closure1"))));
  });
});
