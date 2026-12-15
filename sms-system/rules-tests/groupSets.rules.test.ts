import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  CLASS_A,
  DEPT,
  INST,
  OTHER_DEPT,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seed,
  startEnv,
  stopEnv,
} from "./helpers";
import { buildAuditEntry } from "../src/lib/auditEntry";

// Group sets and their views (GROUP_WORK_SPEC.md sections 4 and 9, PR W1a). subj1 is teacherA's, in DEPT; subj2 is
// teacherB's, in OTHER_DEPT. The set "set1" is subj1's, with studentA and studentA2 in group g1.

const sets = `institutions/${INST}/groupSets`;
const set1 = `${sets}/set1`;

const scope = {
  classId: CLASS_A,
  subjectId: "subj1",
  termId: "term1",
  departmentId: DEPT,
};

function newSet(uid: string, over: Record<string, unknown> = {}) {
  return {
    institutionId: INST,
    ...scope,
    kind: "reusable",
    name: "Science pairs",
    groups: [{ id: "g1", name: "Group 1", order: 0 }],
    memberGroup: { studentA: "g1", studentA2: "g1" },
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedBy: uid,
    updatedByName: "Someone",
    updatedAt: serverTimestamp(),
    ...over,
  };
}

const groupView = {
  name: "Group 1",
  memberIds: ["studentA", "studentA2"],
  memberNames: ["Student A", "Student A2"],
  parentIds: ["parentA"],
};

async function seedSubjectsAndSet() {
  await seed(async (db) => {
    await setDoc(doc(db, `institutions/${INST}/subjects/subj1`), {
      teacherIds: ["teacherA"],
      departmentId: DEPT,
    });
    await setDoc(doc(db, `institutions/${INST}/subjects/subj2`), {
      teacherIds: ["teacherB"],
      departmentId: OTHER_DEPT,
    });
    await setDoc(doc(db, set1), {
      ...newSet("teacherA"),
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    await setDoc(doc(db, `${set1}/groupViews/g1`), groupView);
    await setDoc(doc(db, `${set1}/memberViews/studentA`), {
      groupId: "g1",
      groupName: "Group 1",
      memberCount: 2,
    });
  });
}

const saveAs = (uid: string, over: Record<string, unknown> = {}) =>
  updateDoc(doc(as(uid), set1), {
    name: "Renamed",
    updatedBy: uid,
    updatedByName: "Someone",
    updatedAt: serverTimestamp(),
    ...over,
  });

describe("group sets (PR W1a)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedSubjectsAndSet();
  });

  it("lets an admin, a senior teacher of the department and a teacher of the subject create a set", async () => {
    for (const uid of ["admin", "seniorSame", "teacherA"]) {
      await assertSucceeds(
        setDoc(doc(as(uid), `${sets}/new-${uid}`), newSet(uid)),
      );
    }
  });

  it("refuses another subject's teacher, another department's senior, students, parents, the spectator and another school", async () => {
    for (const uid of [
      "teacherB",
      "seniorOther",
      "studentA",
      "parentA",
      "spectator",
      "outsiderAdmin",
    ]) {
      await assertFails(
        setDoc(doc(as(uid), `${sets}/new-${uid}`), newSet(uid)),
      );
    }
  });

  it("refuses a department that isn't the subject's, so a senior teacher's check can't be steered", async () => {
    await assertFails(
      setDoc(
        doc(as("seniorOther"), `${sets}/steered`),
        newSet("seniorOther", { departmentId: OTHER_DEPT }),
      ),
    );
  });

  it("refuses too many groups or members, a long or empty name, a set for one assignment and unknown fields", async () => {
    const groups = Array.from({ length: 61 }, (_, i) => ({
      id: `g${i}`,
      name: `G${i}`,
      order: i,
    }));
    const members = Object.fromEntries(
      Array.from({ length: 101 }, (_, i) => [`u${i}`, "g1"]),
    );
    for (const over of [
      { groups },
      { memberGroup: members },
      { name: "x".repeat(81) },
      { name: "" },
      { kind: "assignment" },
      { assignmentId: "a1" },
      { surprise: true },
    ]) {
      await assertFails(
        setDoc(doc(as("teacherA"), `${sets}/bad`), newSet("teacherA", over)),
      );
    }
  });

  it("lets the set's managers save it, but never change its scope, creator or saver", async () => {
    await assertSucceeds(saveAs("teacherA"));
    await assertSucceeds(saveAs("seniorSame"));
    await assertSucceeds(saveAs("admin"));
    await assertFails(saveAs("teacherB"));
    await assertFails(saveAs("teacherA", { classId: "classB" }));
    await assertFails(saveAs("teacherA", { createdBy: "teacherB" }));
    await assertFails(saveAs("teacherA", { updatedBy: "teacherB" }));
    await assertFails(saveAs("teacherA", { updatedAt: Timestamp.now() }));
  });

  it("saves a set with its audit entry in one transaction, as the app does (lib/groupSets/saveGroupSet.ts)", async () => {
    const { runTransaction } = await import("firebase/firestore");
    for (const uid of ["teacherA", "admin"]) {
      const db = as(uid);
      await assertSucceeds(
        runTransaction(db, async (tx) => {
          await tx.get(doc(db, set1));
          tx.update(doc(db, set1), {
            name: `By ${uid}`,
            updatedBy: uid,
            updatedByName: uid,
            updatedAt: serverTimestamp(),
          });
          tx.set(
            doc(collection(db, `institutions/${INST}/audit_log`)),
            buildAuditEntry({
              institutionId: INST,
              eventType: "group_set_edit",
              detail:
                'Group set "Science pairs" saved: 1 groups, 0 students moved',
              targetUid: "set1",
              targetName: "Science pairs",
              performedBy: uid,
              performedByName: uid,
            }),
          );
        }),
      );
    }
  });

  it("lets the managers delete a set, and no one else", async () => {
    await assertFails(deleteDoc(doc(as("teacherB"), set1)));
    await assertFails(deleteDoc(doc(as("spectator"), set1)));
    await assertSucceeds(deleteDoc(doc(as("teacherA"), set1)));
  });

  it("serves the subject's teacher, a senior teacher and the spectator a list filtered on class, subject and term", async () => {
    const byScope = (uid: string, extra: ReturnType<typeof where>[] = []) =>
      getDocs(
        query(
          collection(as(uid), sets),
          where("classId", "==", CLASS_A),
          where("subjectId", "==", "subj1"),
          where("termId", "==", "term1"),
          ...extra,
        ),
      );
    await assertSucceeds(byScope("teacherA"));
    await assertSucceeds(
      byScope("seniorSame", [where("departmentId", "==", DEPT)]),
    );
    await assertSucceeds(byScope("spectator"));
    await assertSucceeds(byScope("admin"));
    await assertFails(byScope("teacherB"));
    await assertFails(byScope("studentA"));
    await assertFails(byScope("parentA"));
  });

  it("refuses a teacher's list that doesn't filter on the subject", async () => {
    await assertFails(
      getDocs(
        query(
          collection(as("teacherA"), sets),
          where("classId", "==", CLASS_A),
          where("termId", "==", "term1"),
        ),
      ),
    );
  });

  it("lets a copy record the set it came from, as a short string that never changes (PR W1b)", async () => {
    await assertSucceeds(
      setDoc(
        doc(as("teacherA"), `${sets}/copy`),
        newSet("teacherA", { copiedFromSetId: "set1" }),
      ),
    );
    for (const copiedFromSetId of [7, "", "x".repeat(41)]) {
      await assertFails(
        setDoc(
          doc(as("teacherA"), `${sets}/bad-copy`),
          newSet("teacherA", { copiedFromSetId }),
        ),
      );
    }
    await assertFails(saveAs("teacherA", { copiedFromSetId: "other" }));
  });

  it("finds a deleted class's, subject's or term's sets for an admin (PR W1b)", async () => {
    for (const [field, value] of [
      ["classId", CLASS_A],
      ["subjectId", "subj1"],
      ["termId", "term1"],
    ]) {
      await assertSucceeds(
        getDocs(
          query(collection(as("admin"), sets), where(field, "==", value)),
        ),
      );
    }
  });

  it("finds a student's sets for an admin deleting the student (the memberGroup field query)", async () => {
    const { FieldPath } = await import("firebase/firestore");
    await assertSucceeds(
      getDocs(
        query(
          collection(as("admin"), sets),
          where(new FieldPath("memberGroup", "studentA"), ">", ""),
        ),
      ),
    );
  });
});

describe("group set views (PR W1a)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedSubjectsAndSet();
  });

  it("shows a group's names to its members and staff, and to no one else", async () => {
    for (const uid of [
      "studentA",
      "studentA2",
      "teacherA",
      "seniorSame",
      "admin",
      "spectator",
    ]) {
      await assertSucceeds(getDoc(doc(as(uid), `${set1}/groupViews/g1`)));
    }
    for (const uid of ["studentB", "parentA", "teacherB", "outsiderAdmin"]) {
      await assertFails(getDoc(doc(as(uid), `${set1}/groupViews/g1`)));
    }
  });

  it("lets the set's managers list its views to rebuild them, and no one else (PR W1b)", async () => {
    for (const uid of ["teacherA", "seniorSame", "admin"]) {
      await assertSucceeds(getDocs(collection(as(uid), `${set1}/groupViews`)));
      await assertSucceeds(getDocs(collection(as(uid), `${set1}/memberViews`)));
      // The editor's check counts them (one read each).
      await assertSucceeds(
        getCountFromServer(collection(as(uid), `${set1}/memberViews`)),
      );
    }
    for (const uid of ["teacherB", "studentB", "parentA"]) {
      await assertFails(getDocs(collection(as(uid), `${set1}/memberViews`)));
    }
  });

  it("shows a student's group to the student, their linked parent and staff only", async () => {
    for (const uid of ["studentA", "parentA", "teacherA", "spectator"]) {
      await assertSucceeds(
        getDoc(doc(as(uid), `${set1}/memberViews/studentA`)),
      );
    }
    for (const uid of ["studentA2", "parentB", "teacherB"]) {
      await assertFails(getDoc(doc(as(uid), `${set1}/memberViews/studentA`)));
    }
  });

  it("lets the set's managers write views that agree with the set, and never students", async () => {
    await assertSucceeds(
      setDoc(doc(as("teacherA"), `${set1}/groupViews/g1`), {
        ...groupView,
        name: "Red",
      }),
    );
    await assertSucceeds(
      setDoc(doc(as("teacherA"), `${set1}/memberViews/studentA2`), {
        groupId: "g1",
        groupName: "Group 1",
        memberCount: 2,
      }),
    );
    // Not the group the set gives the student, or a student the set doesn't list.
    await assertFails(
      setDoc(doc(as("teacherA"), `${set1}/memberViews/studentA2`), {
        groupId: "g2",
        groupName: "Group 2",
        memberCount: 2,
      }),
    );
    await assertFails(
      setDoc(doc(as("teacherA"), `${set1}/memberViews/studentB`), {
        groupId: "g1",
        groupName: "Group 1",
        memberCount: 2,
      }),
    );
    await assertFails(
      setDoc(doc(as("studentA"), `${set1}/groupViews/g1`), {
        ...groupView,
        memberIds: ["studentA"],
      }),
    );
    await assertFails(
      setDoc(doc(as("teacherB"), `${set1}/groupViews/g1`), groupView),
    );
    await assertFails(
      setDoc(doc(as("teacherA"), `${set1}/groupViews/g1`), {
        ...groupView,
        memberNames: ["One"],
      }),
    );
  });

  it("takes a batch of 8 view writes by a teacher within Firestore's limit on rule lookups", async () => {
    const batch = writeBatch(as("teacherA"));
    for (let i = 0; i < 8; i += 1)
      batch.set(doc(as("teacherA"), `${set1}/groupViews/g${i}`), groupView);
    await assertSucceeds(batch.commit());
  });

  it("lets an admin deleting a student take them out of the set in one batch (lib/groupSets/removeStudent.ts)", async () => {
    const { deleteField } = await import("firebase/firestore");
    const db = as("admin");
    const batch = writeBatch(db);
    batch.update(doc(db, set1), {
      "memberGroup.studentA": deleteField(),
      updatedBy: "admin",
      updatedByName: "Admin",
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, `${set1}/memberViews/studentA`));
    batch.set(doc(db, `${set1}/groupViews/g1`), {
      ...groupView,
      memberIds: ["studentA2"],
      memberNames: ["Student A2"],
      parentIds: [],
    });
    await assertSucceeds(batch.commit());
  });

  it("keeps another school's admin out", async () => {
    await assertFails(
      getDoc(doc(as("outsiderAdmin"), `${set1}/memberViews/studentA`)),
    );
    await assertFails(getDoc(doc(as("outsiderAdmin"), set1)));
    await assertFails(
      setDoc(doc(as("outsiderAdmin"), `${set1}/groupViews/g1`), groupView),
    );
  });
});
