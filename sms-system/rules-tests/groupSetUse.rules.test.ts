import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  arrayRemove,
  arrayUnion,
  deleteDoc,
  deleteField,
  doc,
  serverTimestamp,
  Timestamp,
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
import { buildAuditEntry } from "../src/lib/auditEntry";
import { assignmentDateFields } from "../src/lib/assignmentDates";
import { groupSet, setPath, SET } from "./groupSubmissionFixtures";

// Which assignments use a reusable set (GROUP_WORK_SPEC.md GW24, PR W2b1): the set's assignmentIds, changed by the
// batch that saves or deletes a group assignment, with lastAssignmentChange naming the id. A set in use can't be
// deleted; a set for one assignment goes only once that assignment no longer uses it.

const column = `institutions/${INST}/gradebooks/classA_subj1_term1/columns/col1`;
const set2Path = `institutions/${INST}/groupSets/set2`;
const oneOffPath = `institutions/${INST}/groupSets/a_${AID}`;
const gradebookAssignment = {
  ...assignment,
  subjectId: "subj1",
  gradingMode: "gradebook",
  gradebookColumnId: "col1",
};
const listed = (ids: string[]) => ({ ...groupSet, assignmentIds: ids });

/** The client's list change: one id in or out, named in lastAssignmentChange. */
const useChange = (id: string, add: boolean) => ({
  assignmentIds: add ? arrayUnion(id) : arrayRemove(id),
  lastAssignmentChange: id,
});

describe("group sets in use (PR W2b1)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedDoc(`institutions/${INST}/subjects/subj1`, {
      teacherIds: ["teacherA"],
      departmentId: "dept1",
    });
    await seedDoc(column, { title: "Essay" });
    await seedDoc(assignmentPath, gradebookAssignment);
    await seedDoc(setPath, listed([]));
    await seedDoc(set2Path, listed([]));
  });

  it("lists an assignment on the set in the batch that makes it a group assignment, and needs the list", async () => {
    const db = as("teacherA");
    await assertFails(
      updateDoc(doc(db, assignmentPath), {
        groupWork: { setId: SET, gradeMode: "shared" },
      }),
    );
    const batch = writeBatch(db);
    batch.update(doc(db, assignmentPath), {
      groupWork: { setId: SET, gradeMode: "shared" },
    });
    batch.update(doc(db, setPath), useChange(AID, true));
    await assertSucceeds(batch.commit());
  });

  it("refuses listing an assignment that doesn't use the set, an unnamed change, or another teacher", async () => {
    await assertFails(
      updateDoc(doc(as("teacherA"), setPath), useChange(AID, true)),
    );
    await assertFails(
      updateDoc(doc(as("teacherA"), setPath), {
        assignmentIds: arrayUnion(AID),
      }),
    );
    await seedDoc(assignmentPath, {
      ...gradebookAssignment,
      groupWork: { setId: SET, gradeMode: "shared" },
    });
    await assertFails(
      updateDoc(doc(as("teacherB"), setPath), useChange(AID, true)),
    );
    await assertFails(
      updateDoc(doc(as("teacherA"), setPath), {
        assignmentIds: [AID, "other"],
        lastAssignmentChange: AID,
      }),
    );
    await assertSucceeds(
      updateDoc(doc(as("teacherA"), setPath), useChange(AID, true)),
    );
  });

  it("moves an assignment from one set to another in one batch", async () => {
    await seedDoc(assignmentPath, {
      ...gradebookAssignment,
      groupWork: { setId: SET, gradeMode: "shared" },
    });
    await seedDoc(setPath, listed([AID]));
    const db = as("teacherA");
    const batch = writeBatch(db);
    batch.update(doc(db, assignmentPath), {
      groupWork: { setId: "set2", gradeMode: "shared" },
    });
    batch.update(doc(db, set2Path), useChange(AID, true));
    batch.update(doc(db, setPath), useChange(AID, false));
    await assertSucceeds(batch.commit());
  });

  it("lists a new assignment in the batch that creates it", async () => {
    // A new assignment's dates are checked against its term (validAssignmentDates), so they are the form's.
    await seedDoc(`institutions/${INST}/terms/term1`, {
      institutionId: INST,
      name: "Term",
      startDate: "2026-09-07",
      endDate: "2027-01-15",
      status: "active",
    });
    const dates = assignmentDateFields("2026-12-31", undefined, "2027-01-15")!;
    const db = as("teacherA");
    const newPath = `institutions/${INST}/assignments/newA`;
    const batch = writeBatch(db);
    batch.set(doc(db, newPath), {
      ...gradebookAssignment,
      dueDate: "2026-12-31",
      dueDateTimestamp: Timestamp.fromDate(dates.dueDateTimestamp),
      termEndAt: Timestamp.fromDate(dates.termEndAt),
      submissionsCloseAt: Timestamp.fromDate(dates.submissionsCloseAt),
      groupWork: { setId: SET, gradeMode: "individual" },
    });
    batch.update(doc(db, setPath), useChange("newA", true));
    await assertSucceeds(batch.commit());
  });

  it("lets an admin delete a group assignment and take it off its set in the last batch", async () => {
    await seedDoc(assignmentPath, {
      ...gradebookAssignment,
      groupWork: { setId: SET, gradeMode: "shared" },
    });
    await seedDoc(setPath, listed([AID]));
    const db = as("admin");
    const batch = writeBatch(db);
    batch.delete(doc(db, assignmentPath));
    batch.set(
      doc(db, `institutions/${INST}/audit_log/del1`),
      buildAuditEntry({
        institutionId: INST,
        eventType: "assignment_delete",
        detail: "Deleted assignment Essay",
        targetUid: AID,
        targetName: "Essay",
        performedBy: "admin",
        performedByName: "admin",
      }),
    );
    batch.update(doc(db, setPath), useChange(AID, false));
    await assertSucceeds(batch.commit());
  });

  it("takes an assignment off the list only once it no longer uses the set", async () => {
    await seedDoc(assignmentPath, {
      ...gradebookAssignment,
      groupWork: { setId: SET, gradeMode: "shared" },
    });
    await seedDoc(setPath, listed([AID]));
    const db = as("teacherA");
    await assertFails(updateDoc(doc(db, setPath), useChange(AID, false)));
    const batch = writeBatch(db);
    batch.update(doc(db, assignmentPath), { groupWork: deleteField() });
    batch.update(doc(db, setPath), useChange(AID, false));
    await assertSucceeds(batch.commit());
  });

  it("refuses deleting a reusable set an assignment uses, and allows it once the list is empty", async () => {
    await seedDoc(setPath, listed([AID]));
    await assertFails(deleteDoc(doc(as("teacherA"), setPath)));
    await seedDoc(setPath, listed([]));
    await assertSucceeds(deleteDoc(doc(as("teacherA"), setPath)));
  });

  it("refuses a new set that already lists assignments, and an editor save that changes the list", async () => {
    const db = as("teacherA");
    const fresh = {
      ...listed([AID]),
      createdBy: "teacherA",
      createdAt: serverTimestamp(),
      updatedBy: "teacherA",
      updatedByName: "Teacher A",
      updatedAt: serverTimestamp(),
    };
    await assertFails(
      writeBatch(db)
        .set(doc(db, `institutions/${INST}/groupSets/s9`), fresh)
        .commit(),
    );
    await assertFails(
      updateDoc(doc(db, setPath), {
        name: "Renamed",
        assignmentIds: [AID],
        updatedBy: "teacherA",
        updatedByName: "Teacher A",
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("deletes a set for one assignment only once that assignment is gone or no longer uses it", async () => {
    const { assignmentIds: _list, ...reusable } = groupSet;
    void _list;
    await seedDoc(oneOffPath, {
      ...reusable,
      kind: "assignment",
      assignmentId: AID,
    });
    await seedDoc(assignmentPath, {
      ...gradebookAssignment,
      groupWork: { setId: `a_${AID}`, gradeMode: "shared" },
    });
    const db = as("teacherA");
    await assertFails(deleteDoc(doc(db, oneOffPath)));
    await seedDoc(assignmentPath, gradebookAssignment);
    await assertSucceeds(deleteDoc(doc(db, oneOffPath)));
  });
});
