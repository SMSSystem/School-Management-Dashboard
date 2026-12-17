import { writeBatch } from "firebase/firestore";
import {
  addChunk,
  addChunkDeletes,
  addCommit,
  addReserve,
  addUploadRemoval,
  type UploadRef,
} from "../src/lib/submissionUpload/uploadBatches";
import {
  planChunks,
  totalBytesOf,
  type SubmissionFileMeta,
} from "../src/lib/submissionUpload/uploadPlan";
import { CLASS_A, DEPT, INST, as, seedDoc } from "./helpers";
import {
  assignment,
  assignmentPath,
  AID,
  due,
  justNow,
  termEndAt,
} from "./submissionUploadFixtures";

// Shared by the group submission rules tests (GROUP_WORK_SPEC.md sections 5 and 9, PR W2a). The assignment is the
// chunk tests' one, made a group assignment on set1, whose group g1 is studentA and studentA2 (parentA is studentA's
// parent). Every batch is built by the page's own builders (src/lib/submissionUpload/uploadBatches.ts).

export const SET = "set1";
export const GROUP = "g1";
export const setPath = `institutions/${INST}/groupSets/${SET}`;
export const viewPath = `${setPath}/groupViews/${GROUP}`;

export const view = {
  name: "Group 1",
  memberIds: ["studentA", "studentA2"],
  memberNames: ["Student A", "Student A2"],
  parentIds: ["parentA"],
};

export const groupSet = {
  institutionId: INST,
  classId: CLASS_A,
  subjectId: "subj1",
  termId: assignment.termId,
  departmentId: DEPT,
  kind: "reusable",
  name: "Pairs",
  groups: [{ id: GROUP, name: "Group 1", order: 0 }],
  memberGroup: { studentA: GROUP, studentA2: GROUP },
  // The assignments that use it (PR W2b1): the chunk tests' assignment.
  assignmentIds: [AID],
};

/** The assignment as a group assignment on set1, the set and g1's view. */
export async function seedGroupAssignment(over: Record<string, unknown> = {}) {
  await seedDoc(assignmentPath, {
    ...assignment,
    subjectId: "subj1",
    gradingMode: "gradebook",
    gradebookColumnId: "col1",
    groupWork: { setId: SET, gradeMode: "shared" },
    ...over,
  });
  await seedDoc(setPath, groupSet);
  await seedDoc(viewPath, view);
}

/** An upload of group g1 by the member `uid`. */
export const gref = (uid: string, uploadId: string): UploadRef => ({
  institutionId: INST,
  assignmentId: AID,
  studentId: uid,
  uploadId,
  groupId: GROUP,
});

export function greserve(
  uid: string,
  uploadId: string,
  files: SubmissionFileMeta[],
  hourly: "create" | "increment" | "reset" = "create",
) {
  const db = as(uid);
  const batch = writeBatch(db);
  addReserve(batch, db, gref(uid, uploadId), files, hourly);
  return batch.commit();
}

export async function gsendChunks(
  uid: string,
  uploadId: string,
  files: SubmissionFileMeta[],
) {
  const db = as(uid);
  for (const slice of planChunks(files)) {
    const batch = writeBatch(db);
    addChunk(
      batch,
      db,
      gref(uid, uploadId),
      slice.id,
      new Uint8Array(slice.end - slice.start),
    );
    await batch.commit();
  }
}

export function gcommit(
  uid: string,
  uploadId: string,
  files: SubmissionFileMeta[],
  over: {
    attemptNumber?: number;
    previousUploadId?: string;
    memberIds?: string[];
    parentIds?: string[];
  } = {},
) {
  const db = as(uid);
  const batch = writeBatch(db);
  const attemptNumber = over.attemptNumber ?? 1;
  addCommit(batch, db, gref(uid, uploadId), {
    files,
    studentName: uid,
    classId: CLASS_A,
    termId: assignment.termId,
    termEndAt,
    assignmentDueDate: assignment.dueDate,
    dueDateTimestamp: due,
    submittedAt: justNow(),
    attemptNumber,
    previousUploadId: over.previousUploadId,
    tombstoneAttempts: attemptNumber === 1 ? null : attemptNumber - 1,
    group: {
      setId: SET,
      groupName: view.name,
      memberIds: over.memberIds ?? view.memberIds,
      parentIds: over.parentIds ?? view.parentIds,
    },
  });
  return batch.commit();
}

/** Reserve, send and commit: a whole group submission by `uid`. */
export async function gsubmit(
  uid: string,
  uploadId: string,
  files: SubmissionFileMeta[],
  over: { attemptNumber?: number; previousUploadId?: string } = {},
  hourly: "create" | "increment" = "create",
) {
  await greserve(uid, uploadId, files, hourly);
  await gsendChunks(uid, uploadId, files);
  await gcommit(uid, uploadId, files, over);
}

/** Removes an upload of g1 as the page does: chunks a few at a time, then the record with the counters. */
export async function gremove(
  by: string,
  uploadId: string,
  files: SubmissionFileMeta[],
  freeGate: boolean,
) {
  const db = as(by);
  const r = gref(by, uploadId);
  const ids = planChunks(files).map((c) => c.id);
  for (let i = 0; i < ids.length; i += 5) {
    const batch = writeBatch(db);
    addChunkDeletes(batch, db, r, ids.slice(i, i + 5));
    await batch.commit();
  }
  const batch = writeBatch(db);
  addUploadRemoval(batch, db, r, totalBytesOf(files), freeGate);
  return batch.commit();
}
