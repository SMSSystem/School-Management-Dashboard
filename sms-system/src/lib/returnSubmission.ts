// Return for resubmission (SUBMISSION_FILES_SPEC.md S19, S36, section 6): the teacher hands graded work back. One
// batch removes the grade from the submission, marks it `returned`, and deletes the result that grading wrote, so
// the old grade doesn't stay in the gradebook or on report cards. The tombstone keeps `wasGraded`: it records that
// the work was graded at some point. The rules allow the result's delete only in this batch (firestore.rules).

import {
  deleteField,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import type { AssignmentDocument } from "./firebase";
import { institutionCollection, institutionSubdoc } from "./paths";
import { GRADE_FIELDS, resultsOfAssignment } from "./submissionChecks";

export async function returnSubmission(p: {
  institutionId: string;
  assignment: Pick<AssignmentDocument, "gradingMode" | "gradebookColumnId"> & {
    id: string;
  };
  studentId: string;
  returnedBy: string;
}): Promise<void> {
  const { institutionId, assignment, studentId, returnedBy } = p;
  // The result grading wrote: found the way grading.ts finds it, by the gradebook column in gradebook mode, else by
  // the assignment, and kept only when this assignment wrote it. Read before the batch, which can't read.
  const byColumn =
    assignment.gradingMode === "gradebook" && assignment.gradebookColumnId;
  const results = await getDocs(
    query(
      institutionCollection(institutionId, "results"),
      byColumn
        ? where("gradebookColumnId", "==", assignment.gradebookColumnId)
        : where("assignmentId", "==", assignment.id),
      where("studentId", "==", studentId),
    ),
  );

  const batch = writeBatch(db);
  batch.update(
    institutionSubdoc(
      institutionId,
      "assignments",
      assignment.id,
      "submissions",
      studentId,
    ),
    {
      ...Object.fromEntries(GRADE_FIELDS.map((key) => [key, deleteField()])),
      status: "returned",
      returnedAt: serverTimestamp(),
      returnedBy,
    },
  );
  const own = resultsOfAssignment(
    results.docs.map((r) => ({
      ref: r.ref,
      assignmentId: r.get("assignmentId"),
    })),
    assignment.id,
  );
  for (const r of own) batch.delete(r.ref);
  await batch.commit();
}
