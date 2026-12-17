import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  doc,
  getDoc,
  getDocs,
  collection,
  Timestamp,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import {
  addGroupGrade,
  addGroupReturn,
  addMemberResults,
  addMemberReturns,
  type GroupRef,
} from "../src/lib/groupGradingBatches";
import {
  batchesOf,
  memberResultFields,
  type MemberGrade,
} from "../src/lib/groupGradingPlan";
import {
  INST,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seedDoc,
  startEnv,
  stopEnv,
} from "./helpers";
import { assignment, AID, assignmentPath } from "./submissionUploadFixtures";
import {
  GROUP,
  SET,
  seedGroupAssignment,
  view,
} from "./groupSubmissionFixtures";

// Grading and returning a group's work (GROUP_WORK_SPEC.md sections 6 and 9, PR W3a), with the page's own batch
// builders (src/lib/groupGradingBatches.ts). The assignment is teacherA's group assignment on set1, in the Gradebook's
// column col1; group g1 has handed in once.

const r: GroupRef = { institutionId: INST, assignmentId: AID, groupId: GROUP };
const sub = `${assignmentPath}/groupSubmissions/${GROUP}`;
const tomb = `${assignmentPath}/groupSubmissionTombstones/${GROUP}`;
const memberGrade = (uid: string) => `${sub}/memberGrades/${uid}`;
const subjectPath = `institutions/${INST}/subjects/subj1`;

async function seedHandedIn(
  memberIds: string[] = view.memberIds,
  over: Record<string, unknown> = {},
) {
  await seedDoc(sub, {
    institutionId: INST,
    assignmentId: AID,
    setId: SET,
    groupId: GROUP,
    groupName: view.name,
    memberIds,
    parentIds: view.parentIds,
    classId: assignment.classId,
    termId: assignment.termId,
    submittedBy: memberIds[0],
    submittedAt: Timestamp.fromMillis(Date.now() - 60_000),
    status: "submitted",
    currentAttemptNumber: 1,
    ...over,
  });
  await seedDoc(tomb, { groupId: GROUP, attemptCount: 1, wasGraded: false });
}

const shared: MemberGrade = { score: 8, maxScore: 10, feedback: "Good" };

function grade(
  db: Firestore,
  mode: "shared" | "individual" = "shared",
  filesDeleteAt: Timestamp | null = null,
) {
  const batch = writeBatch(db);
  addGroupGrade(batch, db, r, {
    mode,
    shared: mode === "shared" ? shared : null,
    graderId: "teacherA",
    graderName: "Teacher A",
    filesDeleteAt,
  });
  return batch.commit();
}

const context = {
  assignment: {
    ...assignment,
    id: AID,
    subjectId: "subj1",
    gradebookColumnId: "col1",
  },
  institutionId: INST,
  columnWeight: 20,
  group: { groupId: GROUP, setId: SET },
  graderId: "teacherA",
  graderName: "Teacher A",
};

function results(db: Firestore, uids: readonly string[], own = false) {
  const batch = writeBatch(db);
  addMemberResults(
    batch,
    db,
    r,
    uids.map((uid) => ({
      uid,
      existingResultId: null,
      fields: memberResultFields(context, { uid, name: uid }, shared),
      ...(own ? { ownGrade: { score: 7, maxScore: 10 } } : {}),
    })),
  );
  return batch.commit();
}

function giveBack(db: Firestore) {
  const batch = writeBatch(db);
  addGroupReturn(batch, db, r, {
    returnedBy: "teacherA",
    termEndAt: assignment.termEndAt,
    filesRemoved: false,
  });
  return batch.commit();
}

describe("grading a group's work (PR W3a)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedGroupAssignment();
    await seedDoc(subjectPath, {
      name: "English",
      teacherIds: ["teacherA"],
      institutionId: INST,
    });
  });

  it("lets the teacher grade the group shared, marking its tombstone, and write each member's result", async () => {
    await seedHandedIn();
    await assertSucceeds(grade(as("teacherA")));
    await assertSucceeds(results(as("teacherA"), view.memberIds));
    const data = (await getDoc(doc(as("teacherA"), sub))).data();
    expect(data).toMatchObject({
      status: "graded",
      gradeMode: "shared",
      grade: 8,
      maxGrade: 10,
    });
    expect((await getDoc(doc(as("teacherA"), tomb))).data()?.wasGraded).toBe(
      true,
    );
    const all = await getDocs(
      collection(as("teacherA"), `institutions/${INST}/results`),
    );
    expect(all.docs.map((d) => d.data().studentId).sort()).toEqual([
      "studentA",
      "studentA2",
    ]);
    expect(all.docs[0].data()).toMatchObject({
      groupId: GROUP,
      groupSetId: SET,
      source: "gradebook",
    });
  });

  it("lets a senior teacher of the department grade the group (staffOfAssignment)", async () => {
    await seedHandedIn();
    await assertSucceeds(grade(as("seniorSame")));
    await assertFails(grade(as("seniorOther")));
  });

  it("moves the files' removal date to 14 days after the grade, and refuses a later one (PR E1)", async () => {
    await seedHandedIn();
    const fortnight = Date.now() + 14 * 24 * 3600_000;
    await assertFails(
      grade(
        as("teacherA"),
        "shared",
        Timestamp.fromMillis(fortnight + 3_600_000),
      ),
    );
    await assertSucceeds(
      grade(as("teacherA"), "shared", Timestamp.fromMillis(fortnight - 30_000)),
    );
    const data = (await getDoc(doc(as("teacherA"), sub))).data();
    expect(data?.filesDeleteAt.toMillis()).toBe(fortnight - 30_000);
  });

  it("refuses grading by a student, a member, the spectator or another teacher", async () => {
    await seedHandedIn();
    for (const uid of ["studentA", "studentB", "spectator", "teacherB"])
      await assertFails(grade(as(uid)));
  });

  it("refuses an unknown grade mode", async () => {
    await seedHandedIn();
    const db = as("teacherA");
    const batch = writeBatch(db);
    batch.update(doc(db, sub), {
      status: "graded",
      gradeMode: "pairs",
      grade: 1,
      maxGrade: 2,
    });
    await assertFails(batch.commit());
  });

  it("keeps individual grades in memberGrades, read by that member, their parent and staff, never another member", async () => {
    await seedHandedIn();
    await assertSucceeds(grade(as("teacherA"), "individual"));
    await assertSucceeds(results(as("teacherA"), view.memberIds, true));
    expect(
      (await getDoc(doc(as("teacherA"), sub))).data()?.grade,
    ).toBeUndefined();
    await assertSucceeds(getDoc(doc(as("studentA"), memberGrade("studentA"))));
    await assertSucceeds(getDoc(doc(as("parentA"), memberGrade("studentA"))));
    await assertSucceeds(getDoc(doc(as("admin"), memberGrade("studentA"))));
    await assertFails(getDoc(doc(as("studentA2"), memberGrade("studentA"))));
    await assertFails(getDoc(doc(as("parentA"), memberGrade("studentA2"))));
    // The spectator reads results and the group's work (GW15), so its members' grades too.
    await assertSucceeds(getDoc(doc(as("spectator"), memberGrade("studentA"))));
  });

  it("refuses a member's own grade for someone not in the group, or over the maximum, or by a student", async () => {
    await seedHandedIn();
    const teacher = as("teacherA");
    const put = (db: Firestore, uid: string, data: Record<string, unknown>) => {
      const batch = writeBatch(db);
      batch.set(doc(db, memberGrade(uid)), data);
      return batch.commit();
    };
    await assertFails(put(teacher, "studentB", { grade: 5, maxGrade: 10 }));
    await assertFails(put(teacher, "studentA", { grade: 11, maxGrade: 10 }));
    await assertFails(
      put(teacher, "studentA", { grade: 5, maxGrade: 10, note: "x" }),
    );
    await assertFails(
      put(as("studentA"), "studentA", { grade: 10, maxGrade: 10 }),
    );
    await assertSucceeds(
      put(teacher, "studentA", { grade: 5, maxGrade: 10, feedback: "Fine" }),
    );
  });

  it("returns the group, then deletes the members' results and own grades in later batches", async () => {
    await seedHandedIn();
    const teacher = as("teacherA");
    await grade(teacher, "individual");
    await results(teacher, view.memberIds, true);
    await assertSucceeds(giveBack(teacher));
    const data = (await getDoc(doc(teacher, sub))).data();
    expect(data).toMatchObject({ status: "returned", returnedBy: "teacherA" });
    expect(data?.gradeMode).toBeUndefined();
    const ids = (
      await getDocs(collection(teacher, `institutions/${INST}/results`))
    ).docs.map((d) => d.id);
    const batch = writeBatch(teacher);
    addMemberReturns(batch, teacher, r, {
      resultIds: ids,
      memberGradeUids: view.memberIds,
    });
    await assertSucceeds(batch.commit());
    expect(
      (await getDocs(collection(teacher, `institutions/${INST}/results`))).size,
    ).toBe(0);
    expect((await getDoc(doc(teacher, memberGrade("studentA")))).exists()).toBe(
      false,
    );
  });

  it("refuses a Return at attempt 20, after closing, or of work not graded", async () => {
    await seedHandedIn(view.memberIds, { status: "submitted" });
    await assertFails(giveBack(as("teacherA")));
    await seedHandedIn(view.memberIds, {
      status: "graded",
      currentAttemptNumber: 20,
    });
    await assertFails(giveBack(as("teacherA")));
    await seedHandedIn(view.memberIds, { status: "graded" });
    await seedGroupAssignment({
      submissionsCloseAt: Timestamp.fromMillis(Date.now() - 60_000),
    });
    await assertFails(giveBack(as("teacherA")));
  });

  it("refuses a member changing the grade", async () => {
    await seedHandedIn();
    const db = as("studentA");
    const batch = writeBatch(db);
    batch.update(doc(db, sub), {
      grade: 10,
      maxGrade: 10,
      status: "graded",
      gradeMode: "shared",
    });
    await assertFails(batch.commit());
  });

  it("grades and returns a 30-member group in batches of 8, within the rule-call limit (the spec's gate)", async () => {
    const thirty = Array.from({ length: 30 }, (_, i) => `member${i}`);
    await seedHandedIn(thirty);
    const teacher = as("teacherA");
    await assertSucceeds(grade(teacher, "individual"));
    for (const chunk of batchesOf(thirty))
      await assertSucceeds(results(teacher, chunk, true));
    const all = await getDocs(
      collection(teacher, `institutions/${INST}/results`),
    );
    expect(all.size).toBe(30);
    await assertSucceeds(giveBack(teacher));
    const byStudent = new Map(
      all.docs.map((d) => [d.data().studentId as string, d.id]),
    );
    for (const chunk of batchesOf(thirty)) {
      const batch = writeBatch(teacher);
      addMemberReturns(batch, teacher, r, {
        resultIds: chunk.map((uid) => byStudent.get(uid)!),
        memberGradeUids: chunk,
      });
      await assertSucceeds(batch.commit());
    }
    expect(
      (await getDocs(collection(teacher, `institutions/${INST}/results`))).size,
    ).toBe(0);
  });

  it("lets an admin delete a member's own grade (an assignment delete)", async () => {
    await seedHandedIn();
    await seedDoc(memberGrade("studentA"), { grade: 5, maxGrade: 10 });
    const db = as("admin");
    const batch = writeBatch(db);
    batch.delete(doc(db, memberGrade("studentA")));
    await assertSucceeds(batch.commit());
  });
});
