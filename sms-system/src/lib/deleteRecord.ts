import {
  deleteDoc,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { deleteBlobs } from "@/lib/blobStore";
import { noteFileDocs } from "@/lib/lessonNoteFile";
import { deleteAssignmentCascade } from "@/lib/assignmentDelete";
import { queryClient } from "@/lib/queryClient";
import { invalidateUserCounts } from "@/lib/invalidateUserCounts";
import { removeClassFromStudents } from "@/lib/classDeletion";
import {
  collectionNameFor,
  FLAT_TABLES,
  type TableName,
} from "@/lib/formTables";
import { deleteExamCascade } from "@/lib/examDelete";
import { deleteRubricAndFile } from "@/lib/rubricFileStore";
import type { ExamActor } from "@/lib/examContent";
import {
  removeGroupSetsOf,
  type ScopeField,
} from "@/lib/groupSets/removeScope";
import { deleteBlockTerm } from "@/lib/blockDelete";
import { sessionDocsWhere } from "@/lib/sessionChangesData";

// The group sets a class, subject or term owns (PR W1b): they go before the record, while its id still finds them.
const GROUP_SET_FIELD: Partial<Record<TableName, ScopeField>> = {
  class: "classId",
  subject: "subjectId",
  term: "termId",
};

/**
 * Deletes a subject, class or term in one batch with what hangs off it (`extra`) and its session changes
 * (SESSION_CHANGES_SPEC.md 7): Firestore doesn't cascade, and the rules allow those deletes once the record is gone in
 * the same batch.
 */
async function deleteWithSessions(
  institutionId: string,
  table: "subject" | "class" | "term",
  id: string,
  extra: DocumentReference[] = [],
): Promise<void> {
  const sessions = await sessionDocsWhere(
    institutionId,
    GROUP_SET_FIELD[table] as ScopeField,
    id,
  );
  const batch = writeBatch(db);
  extra.forEach((ref) => batch.delete(ref));
  sessions.refs.forEach((ref) => batch.delete(ref));
  batch.delete(institutionDoc(institutionId, collectionNameFor(table), id));
  await batch.commit();
}

// What the Delete button of the Add/Edit/Delete dialog does for each table. Firestore does not cascade, so a lesson
// note, a subject, an assignment, an exam, a class and a rubric each clean up what hangs off them; every other table is one
// document. Throws if anything fails (the dialog shows "Failed to delete. Please try again."). The exam and the
// assignment need the person deleting them for their audit entries. `blockYearId` names a custom time block's year
// when the term is that block's (SESSION_CHANGES_SPEC.md SC21): the whole block goes, and only if nothing uses it.
export async function deleteRecord(
  table: TableName,
  institutionId: string,
  id: string,
  actor?: ExamActor,
  options: { blockYearId?: string } = {},
): Promise<void> {
  if (table === "rubric") {
    await deleteRubricAndFile(institutionId, id, actor);
    return;
  }
  if (table === "term" && options.blockYearId) {
    // The in-use check refuses a block with classes or assignments, so its group sets (if any) go after the batch.
    await deleteBlockTerm({
      institutionId,
      termId: id,
      yearId: options.blockYearId,
    });
    if (actor)
      await removeGroupSetsOf({ institutionId, field: "termId", id, actor });
    return;
  }
  const groupField = GROUP_SET_FIELD[table];
  if (groupField) {
    if (!actor)
      throw new Error(
        "Deleting this needs the person deleting it, for the group sets' audit entries.",
      );
    await removeGroupSetsOf({ institutionId, field: groupField, id, actor });
  }
  if (table === "lesson_note") {
    // Firestore doesn't cascade: each file lives in its own
    // sub-document (up to twelve), so they're all removed in the same
    // batch (also clears an orphan if one ever exists).
    const noteRef = institutionDoc(institutionId, "lessonNotes", id);
    // A file over 500KB lives in the Realtime Database: read the keys
    // first (the sub-documents are about to go), and remove those
    // files only once the records are gone.
    const files = await noteFileDocs(institutionId, id);
    const batch = writeBatch(db);
    files.forEach((f) => batch.delete(doc(noteRef, "attachment", f.id)));
    batch.delete(noteRef);
    await batch.commit();
    void deleteBlobs(
      institutionId,
      files.flatMap((f) => (f.blobKey ? [f.blobKey] : [])),
    );
    return;
  }
  if (table === "subject") {
    // Firestore doesn't cascade: the subject's enrollments
    // (subjectEnrollments/{subjectId}_{classId}) are removed in the same
    // batch. Left behind, they kept showing a deleted subject in every
    // enrolled student's "By Subject" attendance.
    const enrollments = await getDocs(
      query(
        institutionCollection(institutionId, "subjectEnrollments"),
        where("subjectId", "==", id),
      ),
    );
    await deleteWithSessions(
      institutionId,
      table,
      id,
      enrollments.docs.map((d) => d.ref),
    );
    return;
  }
  if (table === "assignment") {
    // The students' submissions, attempts and tombstones go first, the assignment last with its audit entry, then a
    // large teacher file in the Realtime Database (assignmentDelete.ts). Grades in results stay.
    if (!actor)
      throw new Error("Deleting an assignment needs the person deleting it.");
    await deleteAssignmentCascade({ institutionId, assignmentId: id, actor });
    return;
  }
  if (table === "exam") {
    // An online exam's questions, key, attempts, grades and extra-time entries go first, the exam last (examDelete.ts).
    if (!actor)
      throw new Error("Deleting an exam needs the person deleting it.");
    await deleteExamCascade({ institutionId, examId: id, actor });
    return;
  }
  if (table === "class") {
    // The class goes from students' additional classes first; the class document last, with its session changes.
    await removeClassFromStudents(institutionId, id);
    queryClient.invalidateQueries({ queryKey: ["users", institutionId] });
    invalidateUserCounts(institutionId);
  }
  if (groupField) {
    // A class or a term (a subject returned above): the record with its session changes.
    await deleteWithSessions(institutionId, table as "class" | "term", id);
    return;
  }
  const ref = FLAT_TABLES.has(table)
    ? doc(db, collectionNameFor(table), id)
    : institutionDoc(institutionId, collectionNameFor(table), id);
  await deleteDoc(ref);
}
