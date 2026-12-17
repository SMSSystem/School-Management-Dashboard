import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  doc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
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
import { assignment, assignmentPath, AID } from "./submissionUploadFixtures";
import { groupSet, setPath } from "./groupSubmissionFixtures";

// A group assignment (GROUP_WORK_SPEC.md GW11 and section 9, PR W2a): groupWork needs the Gradebook and a set for the
// assignment's class, subject and term; a set for this assignment only is made in the same batch.

const column = `institutions/${INST}/gradebooks/classA_subj1_term1/columns/col1`;
const groupWork = { setId: "set1", gradeMode: "shared" };

// A new set lists no assignments: only a reusable set does, from the assignments' own batches (PR W2b1).
const { assignmentIds: _listed, ...unlisted } = groupSet;
void _listed;

function oneOffSet(assignmentId: string) {
  return {
    ...unlisted,
    kind: "assignment",
    assignmentId,
    name: "Essay groups",
    groups: [],
    memberGroup: {},
    createdBy: "teacherA",
    createdAt: serverTimestamp(),
    updatedBy: "teacherA",
    updatedByName: "Teacher A",
    updatedAt: serverTimestamp(),
  };
}

describe("group assignments (PR W2a)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedDoc(`institutions/${INST}/subjects/subj1`, {
      teacherIds: ["teacherA"],
      departmentId: "dept1",
    });
    await seedDoc(column, { title: "Essay" });
    await seedDoc(assignmentPath, {
      ...assignment,
      subjectId: "subj1",
      gradingMode: "gradebook",
      gradebookColumnId: "col1",
    });
    await seedDoc(setPath, groupSet);
  });

  it("lets the teacher make it a group assignment on a set for its class, subject and term", async () => {
    await assertSucceeds(
      updateDoc(doc(as("teacherA"), assignmentPath), { groupWork }),
    );
    await assertSucceeds(
      updateDoc(doc(as("teacherA"), assignmentPath), {
        groupWork: { setId: "set1", gradeMode: "individual" },
      }),
    );
  });

  it("refuses group work outside the Gradebook (GW11)", async () => {
    await seedDoc(assignmentPath, {
      ...assignment,
      subjectId: "subj1",
      gradingMode: "standalone",
    });
    await assertFails(
      updateDoc(doc(as("teacherA"), assignmentPath), { groupWork }),
    );
  });

  it("refuses a set of another class, subject or term, a missing set, or a bad shape", async () => {
    for (const over of [
      { classId: "classB" },
      { subjectId: "subj2" },
      { termId: "term2" },
    ]) {
      await seedDoc(setPath, { ...groupSet, ...over });
      await assertFails(
        updateDoc(doc(as("teacherA"), assignmentPath), { groupWork }),
      );
    }
    await seedDoc(setPath, groupSet);
    for (const bad of [
      { setId: "nope", gradeMode: "shared" },
      { setId: "set1", gradeMode: "best" },
      { setId: "set1", gradeMode: "shared", extra: 1 },
      { setId: "set1" },
    ]) {
      await assertFails(
        updateDoc(doc(as("teacherA"), assignmentPath), { groupWork: bad }),
      );
    }
  });

  it("makes a set for this assignment only in the same batch, and refuses another assignment's", async () => {
    const db = as("teacherA");
    const own = `institutions/${INST}/groupSets/a_${AID}`;
    const batch = writeBatch(db);
    batch.set(doc(db, own), oneOffSet(AID));
    batch.update(doc(db, assignmentPath), {
      groupWork: { setId: `a_${AID}`, gradeMode: "shared" },
    });
    await assertSucceeds(batch.commit());

    const other = `institutions/${INST}/groupSets/a_other`;
    await seedDoc(other, {
      ...groupSet,
      kind: "assignment",
      assignmentId: "other",
    });
    await assertFails(
      updateDoc(doc(db, assignmentPath), {
        groupWork: { setId: "a_other", gradeMode: "shared" },
      }),
    );
  });

  it("refuses a set for one assignment without its assignmentId, and a reusable set with one", async () => {
    const db = as("teacherA");
    const { assignmentId: _drop, ...noId } = oneOffSet(AID);
    void _drop;
    await assertFails(
      writeBatch(db)
        .set(doc(db, `institutions/${INST}/groupSets/s2`), noId)
        .commit(),
    );
    await assertFails(
      writeBatch(db)
        .set(doc(db, `institutions/${INST}/groupSets/s3`), {
          ...oneOffSet(AID),
          kind: "reusable",
        })
        .commit(),
    );
  });
});
