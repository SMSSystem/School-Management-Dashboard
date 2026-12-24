import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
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
import {
  runSessionPlan,
  type SaveSessionInput,
} from "../src/lib/sessionChangeTransaction";
import {
  planSessionSave,
  splitSessionDocs,
  subjectEndId,
  type SessionPlan,
} from "../src/lib/sessions";

// The Change session dialog's saves against the rules (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, sections 5.3
// and 5.4), PR SC-C2: the app's own planner and transaction (src/lib/sessions/plan.ts, src/lib/sessionChangeTransaction.ts)
// run as each role, so what the dialog writes is what the rules allow. Also the senior teacher's register read
// (section 8). Block A (t1) runs 5 Oct–18 Dec 2026, custom mode; Maths (s1) meets class A on Tuesdays, taught by
// teacherA and seniorSame.

const base = `institutions/${INST}`;

const input = (
  uid: string,
  over: Partial<SaveSessionInput> = {},
): SaveSessionInput => ({
  institutionId: INST,
  uid,
  name: uid,
  subjectName: "Maths",
  className: "Class A",
  subject: { id: "s1", frequency: "weekly", sessionDayOfWeek: [2] },
  classId: CLASS_A,
  termId: "t1",
  calendar: {
    termStart: "2026-10-05",
    termEnd: "2026-12-18",
    schoolWeekDays: [1, 2, 3, 4, 5],
    nonSchoolDays: [],
  },
  calendarMode: "custom",
  sessions: [{ date: "2026-12-01" }],
  action: { kind: "move", newDates: { "2026-12-01": "2027-01-12" } },
  reason: "School trip",
  ...over,
});

/** Plans from what is stored now (as the app does just before saving) and runs the plan as that user. */
async function save(
  uid: string,
  over: Partial<SaveSessionInput> = {},
): Promise<SessionPlan> {
  const snap = await getDocs(collection(as("admin"), `${base}/sessionChanges`));
  const { changes, ends } = splitSessionDocs(
    snap.docs.map((d) => ({ id: d.id, data: d.data() })),
  );
  const p = input(uid, over);
  const plan = planSessionSave({ ...p, changes, ends });
  if ("error" in plan) throw new Error(plan.error);
  const endId = subjectEndId("s1", CLASS_A, "t1");
  await runSessionPlan(
    as(uid),
    p,
    plan,
    ends.find((e) => e.id === endId),
  );
  return plan;
}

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

beforeAll(startEnv);
afterAll(stopEnv);
beforeEach(async () => {
  await resetAndSeedUsers();
  await seed(async (db) => {
    await setDoc(doc(db, base), { name: "School", calendarMode: "custom" });
    await setDoc(doc(db, `${base}/terms/t1`), {
      institutionId: INST,
      name: "Block A",
      startDate: "2026-10-05",
      endDate: "2026-12-18",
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

describe("the dialog's saves", () => {
  it("lets a regular teacher of the subject move a session past the block's end, with its subject-end doc and audit entry", async () => {
    const plan = await save("teacherA");
    if (plan.end?.op !== "set") throw new Error("expected a subject-end doc");
    await assertSucceeds(
      getDoc(doc(as("admin"), `${base}/sessionChanges/${plan.end.id}`)),
    );
  });

  it("lets a senior teacher of the subject and an admin save, and refuses another senior teacher", async () => {
    await assertSucceeds(save("seniorSame"));
    await assertSucceeds(
      save("admin", {
        sessions: [{ date: "2026-12-08" }],
        action: { kind: "tbd" },
      }),
    );
    await assertFails(
      save("seniorOther", {
        sessions: [{ date: "2026-12-15" }],
        action: { kind: "cancel" },
      }),
    );
  });

  it("allows six sessions in one save", async () => {
    const dates = [
      "2026-11-03",
      "2026-11-10",
      "2026-11-17",
      "2026-11-24",
      "2026-12-01",
      "2026-12-08",
    ];
    const newDates = Object.fromEntries(
      dates.map((d, i) => [d, `2026-12-2${i + 1}`]),
    );
    await assertSucceeds(
      save("teacherA", {
        sessions: dates.map((date) => ({ date })),
        action: { kind: "move", newDates },
      }),
    );
  });

  it("moves an added session (a delete and a create in one transaction)", async () => {
    await save("teacherA", {
      sessions: [],
      action: { kind: "add", newDate: "2026-12-02" },
      time: { startTime: "15:00", duration: 60 },
    });
    const snap = await getDoc(
      doc(
        as("admin"),
        `${base}/sessionChanges/sc_s1_${CLASS_A}_add_2026-12-02`,
      ),
    );
    const added = { id: snap.id, ...(snap.data() as object) } as never;
    await assertSucceeds(
      save("teacherA", {
        sessions: [{ date: "2026-12-02", change: added }],
        action: { kind: "move", newDates: { "2026-12-02": "2026-12-03" } },
        time: { startTime: "15:00", duration: 60 },
      }),
    );
  });

  it("switches a postponement to cancelled and undoes it, taking the subject-end doc along", async () => {
    await save("teacherA");
    const read = async () => {
      const snap = await getDoc(
        doc(as("admin"), `${base}/sessionChanges/sc_s1_${CLASS_A}_2026-12-01`),
      );
      return { id: snap.id, ...(snap.data() as object) } as never;
    };
    await assertSucceeds(
      save("teacherA", {
        sessions: [{ date: "2027-01-12", change: await read() }],
        action: { kind: "cancel" },
      }),
    );
    await assertSucceeds(
      save("teacherA", {
        sessions: [{ date: "2026-12-01", change: await read() }],
        action: { kind: "undo" },
      }),
    );
  });

  it("is refused by the transaction once the session's register is saved, before the rules are asked (SC19)", async () => {
    await saveRegister("2026-12-01");
    await expect(save("teacherA")).rejects.toThrow(/took place/);
  });
});

describe("senior teachers and subject registers (section 8)", () => {
  beforeEach(() => saveRegister("2026-11-24"));

  it("lets a senior teacher of the subject read its registers, saved or not yet saved", async () => {
    await assertSucceeds(
      getDoc(
        doc(
          as("seniorSame"),
          `${base}/subjectAttendance/sa_s1_${CLASS_A}_2026-11-24`,
        ),
      ),
    );
    await assertSucceeds(
      getDoc(
        doc(
          as("seniorSame"),
          `${base}/subjectAttendance/sa_s1_${CLASS_A}_2026-12-01`,
        ),
      ),
    );
  });

  it("lets a senior teacher of the subject run the register's week query, and refuses another", async () => {
    const week = (uid: string) =>
      getDocs(
        query(
          collection(as(uid), `${base}/subjectAttendance`),
          where("subjectId", "==", "s1"),
          where("classId", "==", CLASS_A),
          where("sessionDate", ">=", "2026-11-23"),
          where("sessionDate", "<=", "2026-11-29"),
        ),
      );
    const snap = await assertSucceeds(week("seniorSame"));
    expect(snap.size).toBe(1);
    await assertFails(week("seniorOther"));
  });

  it("refuses a senior teacher who doesn't teach the subject", async () => {
    await assertFails(
      getDoc(
        doc(
          as("seniorOther"),
          `${base}/subjectAttendance/sa_s1_${CLASS_A}_2026-11-24`,
        ),
      ),
    );
  });

  it("still doesn't let a senior teacher save a register", async () => {
    await assertFails(
      setDoc(
        doc(
          as("seniorSame"),
          `${base}/subjectAttendance/sa_s1_${CLASS_A}_2026-12-01`,
        ),
        {
          institutionId: INST,
          subjectId: "s1",
          classId: CLASS_A,
          sessionDate: "2026-12-01",
          records: {},
        },
      ),
    );
  });
});
