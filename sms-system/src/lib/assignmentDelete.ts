import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import { db } from "./firebase";
import { buildAuditEntry } from "./auditLog";
import {
  institutionCollection,
  institutionDoc,
  institutionSubcollection,
  institutionSubdoc,
} from "./paths";
import { chunkOperations } from "./deleteUserData";
import { deleteBlob } from "./blobStore";
import { removeSubmissionUploads } from "./submissionUpload/uploadCleanup";
import {
  LEFT_OVER_SET_MESSAGE,
  removeAssignmentOnlySet,
  removeGroupWork,
  setFollowUp,
} from "./assignmentDeleteGroups";
import { reportError } from "./reportError";
import { addSetUse } from "./groupSets/setUse";
import { assignmentDeleteDetail } from "./teacherAudit";
import type { AssignmentDeleteCounts } from "./assignmentDeleteLogic";
import type { ExamActor } from "./examContent";

// The reads and writes behind the Delete button of an assignment (the confirmation's wording is in
// assignmentDeleteLogic.ts). Firestore does not cascade, so every student's submission files (their uploads and
// chunks, with the bytes off the space counters, and the upload gate: submissionUpload/uploadCleanup.ts, PR C2) go
// first, then the submissions, their attempts and the submission tombstones, in batches, and the assignment goes LAST
// in one batch with its audit entry. A failure part-way leaves the assignment in the list, so Delete can be pressed
// again; with the assignment already gone, the leftovers are still cleared. The grades the assignment produced
// (`results`) are the academic record, and in gradebook mode the gradebook's own cells, so they are never touched
// here. A large teacher file in the Realtime Database is removed once the assignment is gone; if that fails,
// scripts/sweep-orphan-blobs.mjs finds it. A student's first upload has no submission document until it commits, so
// the class's other students are checked for an unfinished one too. A student who left the class, or a re-press once
// the assignment is gone, is left to scripts/prune-orphan-submissions.mjs. A group assignment's group work, and a set
// made for it alone, go the same way (assignmentDeleteGroups.ts, PR W2a).

/** The students of the assignment's class who have no submission: one of them may have an unfinished first upload. */
async function studentsWithoutSubmission(
  institutionId: string,
  classId: unknown,
  submitted: ReadonlySet<string>,
): Promise<string[]> {
  if (typeof classId !== "string" || classId === "") return [];
  const students = await getDocs(
    query(
      collection(db, "users"),
      where("institutionId", "==", institutionId),
      where("role", "==", "student"),
      where("classIds", "array-contains", classId),
    ),
  );
  return students.docs.map((d) => d.id).filter((id) => !submitted.has(id));
}

const submissionsOf = (institutionId: string, assignmentId: string) =>
  institutionSubcollection(
    institutionId,
    "assignments",
    assignmentId,
    "submissions",
  );
const tombstonesOf = (institutionId: string, assignmentId: string) =>
  institutionSubcollection(
    institutionId,
    "assignments",
    assignmentId,
    "submissionTombstones",
  );

/** What the confirmation shows: how many submissions (a student's or a group's) go with the assignment and how many grades stay. Three aggregate reads. */
export async function loadAssignmentDeletePreflight(
  institutionId: string,
  assignmentId: string,
): Promise<AssignmentDeleteCounts> {
  const [submissions, groups, grades] = await Promise.all([
    getCountFromServer(submissionsOf(institutionId, assignmentId)),
    // Groups' submissions (GROUP_WORK_SPEC.md, PR W2b1): none unless it is a group assignment.
    getCountFromServer(
      institutionSubcollection(institutionId, "assignments", assignmentId, "groupSubmissions"),
    ),
    getCountFromServer(
      query(
        institutionCollection(institutionId, "results"),
        where("assignmentId", "==", assignmentId),
      ),
    ),
  ]);
  return {
    submissions: submissions.data().count,
    groups: groups.data().count,
    results: grades.data().count,
  };
}

/** Deletes an assignment with its submissions, their attempts and the tombstones, then the assignment with an audit entry. */
export async function deleteAssignmentCascade(p: {
  institutionId: string;
  assignmentId: string;
  actor: ExamActor;
}): Promise<void> {
  const assignmentRef = institutionDoc(
    p.institutionId,
    "assignments",
    p.assignmentId,
  );
  const snap = await getDoc(assignmentRef);

  const [submissionDocs, tombstoneDocs] = await Promise.all([
    getDocs(submissionsOf(p.institutionId, p.assignmentId)),
    getDocs(tombstonesOf(p.institutionId, p.assignmentId)),
  ]);
  const attemptDocs = await Promise.all(
    submissionDocs.docs.map((s) => getDocs(collection(s.ref, "attempts"))),
  );
  const submitted = new Set(submissionDocs.docs.map((s) => s.id));
  const unsubmitted = snap.exists()
    ? await studentsWithoutSubmission(p.institutionId, snap.get("classId"), submitted)
    : [];
  // One student at a time: each upload's counter batch writes the two shared counters.
  for (const studentId of [...submitted, ...unsubmitted]) {
    await removeSubmissionUploads(db, {
      institutionId: p.institutionId,
      assignmentId: p.assignmentId,
      studentId,
    });
  }

  const setId = snap.exists()
    ? (snap.get("groupWork.setId") as string | undefined)
    : undefined;
  const groups = await removeGroupWork({
    institutionId: p.institutionId,
    assignmentId: p.assignmentId,
    setId,
  });

  const refs: DocumentReference[] = [
    ...groups.refs,
    ...attemptDocs.flatMap((a) => a.docs.map((d) => d.ref)),
    ...submissionDocs.docs.map((d) => d.ref),
    ...tombstoneDocs.docs.map((d) => d.ref),
    // The rubric's grid frozen at the first grade (rubricFreeze.ts), if any: deleting a missing document is fine.
    institutionSubdoc(p.institutionId, "assignments", p.assignmentId, "rubric", "frozen"),
  ];
  for (const group of chunkOperations(refs)) {
    const batch = writeBatch(db);
    for (const ref of group) batch.delete(ref);
    await batch.commit();
  }
  if (!snap.exists()) return; // a delete finished earlier: only leftovers were cleared
  const follow = setFollowUp(p.assignmentId, groups.set);

  const assignment = snap.data() as {
    title?: string;
    className?: string;
    subjectName?: string;
    attachmentBlobKey?: unknown;
  };
  const last = writeBatch(db);
  last.delete(assignmentRef);
  if (follow.unlist) addSetUse(last, p.institutionId, follow.unlist, p.assignmentId, false);
  last.set(
    doc(institutionCollection(p.institutionId, "audit_log")),
    buildAuditEntry({
      institutionId: p.institutionId,
      eventType: "assignment_delete",
      detail: assignmentDeleteDetail({
        title: assignment.title ?? "",
        className: assignment.className,
        subjectName: assignment.subjectName,
        submissions: submissionDocs.size + groups.submitted,
      }),
      targetUid: p.assignmentId,
      targetName: assignment.title ?? "",
      performedBy: p.actor.uid,
      performedByName: p.actor.name,
    }),
  );
  await last.commit();
  // The assignment is gone, so its Delete dialog (in the list's row) has closed: a failure here can't show there. The
  // toast says so, and the set's own Delete on the Student Groups page removes it (PR W2b2).
  await removeAssignmentOnlySet({ institutionId: p.institutionId, ownSet: follow.ownSet, actor: p.actor }).catch(
    (err: unknown) => reportError(err, { what: "the assignment's group set", message: LEFT_OVER_SET_MESSAGE }),
  );
  if (typeof assignment.attachmentBlobKey === "string")
    void deleteBlob(p.institutionId, assignment.attachmentBlobKey);
}
