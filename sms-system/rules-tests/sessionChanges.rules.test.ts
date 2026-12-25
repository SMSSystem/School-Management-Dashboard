import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import {
  CLASS_A,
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

// Session changes (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 5.3), PR SC-C1: who may change a
// session, the shape and id of a change, saved registers, the date limits, the subject-end doc, and the clean-up
// deletes. SC-C3a adds the two list queries the Schedule and the dashboards run (by class and by term). Block A runs 5 Oct–18 Dec 2026; Maths (s1) is taught to class A by teacherA and seniorSame.

const base = `institutions/${INST}`;
const changePath = (id: string) => `${base}/sessionChanges/${id}`;
const ORIGINAL = "2026-12-01";
const SC = `sc_s1_${CLASS_A}_${ORIGINAL}`;
const SE = `se_s1_${CLASS_A}_t1`;

function change(uid: string, over: Record<string, unknown> = {}) {
  return {
    institutionId: INST,
    subjectId: "s1",
    classId: CLASS_A,
    termId: "t1",
    kind: "postponed",
    originalDate: ORIGINAL,
    newDate: "2026-12-15",
    reason: "School trip",
    createdBy: uid,
    createdByName: uid,
    createdAt: serverTimestamp(),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
    ...over,
  };
}

function subjectEnd(uid: string, over: Record<string, unknown> = {}) {
  return {
    institutionId: INST,
    kind: "end",
    subjectId: "s1",
    classId: CLASS_A,
    termId: "t1",
    endDate: "2027-01-12",
    changeId: SC,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
    ...over,
  };
}

const storedChange = (over: Record<string, unknown> = {}) => ({
  ...change("teacherA", over),
  createdAt: new Date("2026-12-02T12:00:00Z"),
  updatedAt: new Date("2026-12-02T12:00:00Z"),
});

function saveRegister(date: string) {
  return seed(async (db) => {
    await setDoc(
      doc(db, `${base}/subjectAttendance/sa_s1_${CLASS_A}_${date}`),
      {
        institutionId: INST,
        subjectId: "s1",
        classId: CLASS_A,
        sessionDate: date,
      },
    );
  });
}

function setCalendarMode(calendarMode: string) {
  return seed(async (db) => {
    await setDoc(doc(db, base), { calendarMode }, { merge: true });
  });
}

const create = (uid: string, id = SC, data = change(uid)) =>
  setDoc(doc(as(uid), changePath(id)), data);

beforeAll(async () => {
  await startEnv();
});
afterAll(stopEnv);
beforeEach(async () => {
  await resetAndSeedUsers();
  await seed(async (db) => {
    await setDoc(doc(db, base), { name: "School", calendarMode: "custom" });
    await setDoc(doc(db, "users/superA"), {
      role: "super_admin",
      status: "active",
    });
    for (const [id, startDate, endDate] of [
      ["t1", "2026-10-05", "2026-12-18"],
      ["t2", "2027-01-04", "2027-03-26"],
    ])
      await setDoc(doc(db, `${base}/terms/${id}`), {
        institutionId: INST,
        name: id,
        startDate,
        endDate,
        status: "active",
      });
    await setDoc(doc(db, `${base}/classes/${CLASS_A}`), {
      institutionId: INST,
      name: "Class A",
      termId: "t1",
    });
    await setDoc(doc(db, `${base}/subjects/s1`), {
      institutionId: INST,
      name: "Maths",
      teacherIds: ["teacherA", "seniorSame"],
    });
  });
});

describe("reading session changes", () => {
  beforeEach(() =>
    seed(async (db) => setDoc(doc(db, changePath(SC)), storedChange())),
  );

  it("lets everyone in the school read them, students, parents and spectators included (SC17)", async () => {
    for (const uid of [
      "admin",
      "teacherB",
      "studentA",
      "parentA",
      "spectator",
      "superA",
    ])
      await assertSucceeds(getDoc(doc(as(uid), changePath(SC))));
  });

  it("refuses another school", async () => {
    await assertFails(getDoc(doc(as("outsiderAdmin"), changePath(SC))));
  });

  // SC-C3a: students', parents' and a class's weeks read by class; a teacher's week reads by term.
  const listBy = (uid: string, field: "classId" | "termId", value: string) =>
    getDocs(
      query(
        collection(as(uid), `${base}/sessionChanges`),
        where(field, "in", [value]),
      ),
    );

  it("lets students and parents list their class's changes, and a teacher a term's (SC-C3a)", async () => {
    for (const uid of ["studentA", "parentA"]) {
      const snap = await assertSucceeds(listBy(uid, "classId", CLASS_A));
      expect(snap.size).toBe(1);
    }
    const snap = await assertSucceeds(listBy("teacherA", "termId", "t1"));
    expect(snap.size).toBe(1);
  });

  it("refuses another school's list query (SC-C3a)", async () => {
    await assertFails(listBy("outsiderAdmin", "classId", CLASS_A));
  });
});

describe("who may change a session (SC2)", () => {
  it("lets the subject's regular and senior teachers, the school's admins and super admins", async () => {
    for (const uid of ["teacherA", "seniorSame", "admin", "superA"]) {
      await assertSucceeds(create(uid));
      await seed(async (db) => deleteDoc(doc(db, changePath(SC))));
    }
  });

  it("refuses another teacher, students, parents, spectators and another school's admin", async () => {
    for (const uid of [
      "teacherB",
      "seniorOther",
      "studentA",
      "parentA",
      "spectator",
      "outsiderAdmin",
    ])
      await assertFails(create(uid));
  });

  it("refuses a change written in someone else's name", async () => {
    await assertFails(
      create("teacherA", SC, change("teacherA", { createdBy: "teacherB" })),
    );
  });
});

describe("the shape of a change (5.1)", () => {
  const bad: [string, Record<string, unknown>][] = [
    ["an unknown field", { note: "x" }],
    ["an empty reason", { reason: "" }],
    ["a reason over 200 characters", { reason: "x".repeat(201) }],
    ["an unknown kind", { kind: "moved" }],
    ["a cancelled session with a new date", { kind: "cancelled" }],
    ["a start time without a duration", { startTime: "10:00" }],
    [
      "a start time off the 15-minute steps",
      { startTime: "10:10", duration: 60 },
    ],
    ["a duration over 480 minutes", { startTime: "10:00", duration: 500 }],
  ];
  for (const [what, over] of bad)
    it(`refuses ${what}`, async () => {
      await assertFails(create("teacherA", SC, change("teacherA", over)));
    });

  it("accepts a TBD postponement, a cancellation and a set time", async () => {
    await assertSucceeds(
      create("teacherA", SC, change("teacherA", { newDate: null })),
    );
    await seed(async (db) => deleteDoc(doc(db, changePath(SC))));
    await assertSucceeds(
      create(
        "teacherA",
        SC,
        change("teacherA", { kind: "cancelled", newDate: null }),
      ),
    );
    await seed(async (db) => deleteDoc(doc(db, changePath(SC))));
    await assertSucceeds(
      create(
        "teacherA",
        SC,
        change("teacherA", { startTime: "17:30", duration: 90 }),
      ),
    );
  });

  it("ties the id to the session: another date in the id, or an added session with an original date, is refused", async () => {
    await assertFails(create("teacherA", `sc_s1_${CLASS_A}_2026-12-02`));
    const added = change("teacherA", { kind: "added", newDate: "2026-12-13" });
    await assertFails(
      create("teacherA", `sc_s1_${CLASS_A}_add_2026-12-13`, added),
    );
    const addedOnly: Record<string, unknown> = { ...added };
    delete addedOnly.originalDate;
    await assertSucceeds(
      create("teacherA", `sc_s1_${CLASS_A}_add_2026-12-13`, addedOnly),
    );
  });

  it("refuses a term that isn't the class's", async () => {
    await assertFails(
      create(
        "teacherA",
        SC,
        change("teacherA", { termId: "t2", newDate: "2027-01-12" }),
      ),
    );
  });
});

describe("saved registers (SC19, SC23)", () => {
  it("refuses a change to a session whose register is saved", async () => {
    await saveRegister(ORIGINAL);
    await assertFails(create("teacherA"));
  });

  it("locks a change once its new date has a saved register: no edit and no undo", async () => {
    await seed(async (db) => setDoc(doc(db, changePath(SC)), storedChange()));
    await saveRegister("2026-12-15");
    const db = as("teacherA");
    await assertFails(
      updateDoc(doc(db, changePath(SC)), {
        kind: "cancelled",
        newDate: null,
        updatedBy: "teacherA",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(deleteDoc(doc(db, changePath(SC))));
  });
});

describe("the date limits (SC6, SC18)", () => {
  it("lets a custom block's session move up to 120 days past its end, and no further", async () => {
    await assertSucceeds(
      create("teacherA", SC, change("teacherA", { newDate: "2027-04-17" })),
    );
    await seed(async (db) => deleteDoc(doc(db, changePath(SC))));
    await assertFails(
      create("teacherA", SC, change("teacherA", { newDate: "2027-04-18" })),
    );
  });

  it("refuses a date before the term's start", async () => {
    await assertFails(
      create("teacherA", SC, change("teacherA", { newDate: "2026-10-04" })),
    );
  });

  it("keeps a standard term's sessions inside the term", async () => {
    await setCalendarMode("academic");
    await assertFails(
      create("teacherA", SC, change("teacherA", { newDate: "2026-12-19" })),
    );
    await assertSucceeds(
      create("teacherA", SC, change("teacherA", { newDate: "2026-12-18" })),
    );
  });
});

describe("updating a change (SC22)", () => {
  beforeEach(() =>
    seed(async (db) => setDoc(doc(db, changePath(SC)), storedChange())),
  );
  const edit = (uid: string, data: Record<string, unknown>) =>
    updateDoc(doc(as(uid), changePath(SC)), {
      ...data,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });

  it("switches a postponement to a cancellation and back", async () => {
    await assertSucceeds(
      edit("teacherA", { kind: "cancelled", newDate: null }),
    );
    await assertSucceeds(
      edit("seniorSame", { kind: "postponed", newDate: "2026-12-16" }),
    );
  });

  it("refuses to change the term or the creator", async () => {
    await assertFails(edit("teacherA", { termId: "t2" }));
    await assertFails(edit("teacherA", { createdBy: "teacherB" }));
  });

  it("keeps an added session added", async () => {
    const id = `sc_s1_${CLASS_A}_add_2026-12-13`;
    const added: Record<string, unknown> = storedChange({
      kind: "added",
      newDate: "2026-12-13",
    });
    delete added.originalDate;
    await seed(async (db) => setDoc(doc(db, changePath(id)), added));
    await assertFails(
      updateDoc(doc(as("teacherA"), changePath(id)), {
        kind: "cancelled",
        newDate: null,
        updatedBy: "teacherA",
        updatedAt: serverTimestamp(),
      }),
    );
  });
});

describe("undo and clean-up deletes (SC20, SC29)", () => {
  beforeEach(() =>
    seed(async (db) => setDoc(doc(db, changePath(SC)), storedChange())),
  );

  it("lets the subject's teacher undo a change, and not another teacher", async () => {
    await assertFails(deleteDoc(doc(as("teacherB"), changePath(SC))));
    await assertSucceeds(deleteDoc(doc(as("teacherA"), changePath(SC))));
  });

  it("lets a change go once its class has moved to another term, even with a saved register (SC29)", async () => {
    await saveRegister(ORIGINAL);
    await assertFails(deleteDoc(doc(as("teacherA"), changePath(SC))));
    await seed(async (db) =>
      setDoc(
        doc(db, `${base}/classes/${CLASS_A}`),
        { termId: "t2" },
        { merge: true },
      ),
    );
    await assertSucceeds(deleteDoc(doc(as("teacherA"), changePath(SC))));
  });

  for (const gone of [`classes/${CLASS_A}`, "subjects/s1", "terms/t1"])
    it(`lets an admin delete it with ${gone.split("/")[0]} in the same batch, even with a saved register`, async () => {
      await saveRegister(ORIGINAL);
      const db = as("admin");
      const batch = writeBatch(db);
      batch.delete(doc(db, `${base}/${gone}`));
      batch.delete(doc(db, changePath(SC)));
      await assertSucceeds(batch.commit());
    });
});

// Production refuses a batch whose rules read more than 20 documents; the emulator doesn't enforce it (one batch of 25
// clean-up deletes passes there), so these show the batches the app sends are allowed, not that bigger ones fail.
describe("clean-up deletes at scale (5.3: at most 20 documents a batch)", () => {
  const SUBJECTS = 25;
  const sid = (i: number) => `sub${i}`;
  const cid = (i: number) => `sc_${sid(i)}_${CLASS_A}_${ORIGINAL}`;

  beforeEach(() =>
    seed(async (db) => {
      for (let i = 0; i < SUBJECTS; i += 1) {
        await setDoc(doc(db, `${base}/subjects/${sid(i)}`), {
          institutionId: INST,
          name: sid(i),
          teacherIds: ["teacherA"],
        });
        await setDoc(
          doc(db, changePath(cid(i))),
          storedChange({ subjectId: sid(i) }),
        );
      }
    }),
  );

  it("deletes a class, then its changes across 25 subjects in batches of six", async () => {
    const db = as("admin");
    await assertSucceeds(deleteDoc(doc(db, `${base}/classes/${CLASS_A}`)));
    for (let i = 0; i < SUBJECTS; i += 6) {
      const batch = writeBatch(db);
      for (let j = i; j < Math.min(i + 6, SUBJECTS); j += 1)
        batch.delete(doc(db, changePath(cid(j))));
      await assertSucceeds(batch.commit());
    }
  });

  it("lets an admin delete twelve subject-end docs in one batch (a block-date save)", async () => {
    // The save moves the block's end past them in the same batch (SC-D1: a lone end goes once the end reaches it).
    await seed(async (db) => {
      await setDoc(
        doc(db, `${base}/terms/t1`),
        { endDate: "2027-01-15" },
        { merge: true },
      );
      for (let i = 0; i < 12; i += 1)
        await setDoc(doc(db, changePath(`se_${sid(i)}_${CLASS_A}_t1`)), {
          ...subjectEnd("admin", { subjectId: sid(i), changeId: cid(i) }),
          updatedAt: new Date("2026-12-02T12:00:00Z"),
        });
    });
    const db = as("admin");
    const batch = writeBatch(db);
    for (let i = 0; i < 12; i += 1)
      batch.delete(doc(db, changePath(`se_${sid(i)}_${CLASS_A}_t1`)));
    await assertSucceeds(batch.commit());
  });
});

describe("the subject-end doc (5.2)", () => {
  function moveWithEnd(
    uid: string,
    endOver: Record<string, unknown> = {},
    newDate = "2027-01-12",
  ) {
    const db = as(uid);
    const batch = writeBatch(db);
    batch.set(doc(db, changePath(SC)), change(uid, { newDate }));
    batch.set(doc(db, changePath(SE)), subjectEnd(uid, endOver));
    return batch.commit();
  }

  it("is written with the change whose date it carries", async () => {
    await assertSucceeds(moveWithEnd("teacherA"));
  });

  it("can't stand alone, or carry another date than its change", async () => {
    await assertFails(
      setDoc(doc(as("admin"), changePath(SE)), subjectEnd("admin")),
    );
    await assertFails(moveWithEnd("teacherA", { endDate: "2027-01-13" }));
  });

  it("only runs past a custom block's end, by at most 120 days", async () => {
    await assertFails(
      moveWithEnd("teacherA", { endDate: "2026-12-15" }, "2026-12-15"),
    );
    await assertFails(
      moveWithEnd("teacherA", { endDate: "2027-04-18" }, "2027-04-18"),
    );
  });

  it("doesn't exist in standard mode", async () => {
    await setCalendarMode("academic");
    await assertFails(moveWithEnd("teacherA"));
  });

  it("must follow its change: an undo or a new date that leaves it behind is refused", async () => {
    await seed(async (db) => {
      await setDoc(
        doc(db, changePath(SC)),
        storedChange({ newDate: "2027-01-12" }),
      );
      await setDoc(doc(db, changePath(SE)), {
        ...subjectEnd("teacherA"),
        updatedAt: new Date("2026-12-02T12:00:00Z"),
      });
    });
    const db = as("teacherA");
    await assertFails(deleteDoc(doc(db, changePath(SC))));
    await assertFails(
      updateDoc(doc(db, changePath(SC)), {
        newDate: "2027-01-20",
        updatedBy: "teacherA",
        updatedAt: serverTimestamp(),
      }),
    );
    let batch = writeBatch(db);
    batch.update(doc(db, changePath(SC)), {
      newDate: "2027-01-20",
      updatedBy: "teacherA",
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, changePath(SE)), {
      endDate: "2027-01-20",
      updatedBy: "teacherA",
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(batch.commit());
    batch = writeBatch(db);
    batch.delete(doc(db, changePath(SC)));
    batch.delete(doc(db, changePath(SE)));
    await assertSucceeds(batch.commit());
  });
});

describe("one save of several sessions (9.1: at most 6)", () => {
  const dates = [
    "2026-11-03",
    "2026-11-10",
    "2026-11-17",
    "2026-11-24",
    "2026-12-01",
    "2026-12-08",
  ];

  function moveMany(db: Firestore, list: string[]) {
    return runTransaction(db, async (tx) => {
      for (const d of list)
        tx.set(
          doc(db, changePath(`sc_s1_${CLASS_A}_${d}`)),
          change("teacherA", { originalDate: d, newDate: "2026-12-16" }),
        );
    });
  }

  it("saves six sessions in one transaction", async () => {
    await assertSucceeds(moveMany(as("teacherA"), dates));
  });
});

describe("the Audit Log entry (5.5)", () => {
  const entry = (uid: string) =>
    buildAuditEntry({
      institutionId: INST,
      eventType: "session_change",
      detail: "Maths: 1 Dec 2026 postponed to 15 Dec 2026. Reason: School trip",
      targetUid: CLASS_A,
      targetName: "Class A",
      performedBy: uid,
      performedByName: uid,
    });

  it("lets teachers and admins record a session change, and not students", async () => {
    for (const uid of ["teacherA", "seniorSame", "admin"])
      await assertSucceeds(
        setDoc(doc(collection(as(uid), `${base}/audit_log`)), entry(uid)),
      );
    await assertFails(
      setDoc(
        doc(collection(as("studentA"), `${base}/audit_log`)),
        entry("studentA"),
      ),
    );
  });
});
