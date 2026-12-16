import {
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import { buildAuditEntry } from "./auditLog";
import {
  institutionCollection,
  institutionSubcollection,
  institutionSubdoc,
} from "./paths";
import { examExcusedDetail } from "./teacherAudit";
import { excusedFields } from "./examExcusedFields";
import { recomputeExamsAverage } from "./examsAverageSync";
import { reportError } from "./reportError";

// Excused marks (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG16, 4.3, 5.6, PR EG-B2): a student with no
// attempt and no score, excused from an exam in the Exams column, so the exam doesn't count in their average. The mark
// is its own record, never a grade, made and removed by the exam's staff with an `exam_edit` audit entry; then that
// student's average is recomputed.

/** The exam an Excused mark belongs to, as the results screen has it. */
export type ExcusedExam = {
  id: string;
  title?: string;
  className?: string;
  subjectName?: string;
  classId: string;
  subjectId: string;
  termId: string;
  departmentId?: string;
};

const excusedRef = (institutionId: string, examId: string, studentId: string) =>
  institutionSubdoc(institutionId, "exams", examId, "excused", studentId);

/** The students excused from an exam (one query, one read per mark, at least one). */
export async function loadExcused(
  institutionId: string,
  examId: string,
): Promise<Set<string>> {
  const snap = await getDocs(
    institutionSubcollection(institutionId, "exams", examId, "excused"),
  );
  return new Set(snap.docs.map((d) => d.id));
}

/**
 * Whether one student is excused from an exam (one read): for the student's or parent's Exams list. A refused or
 * failed read is "not excused", as a refused grade read is "no score yet" (loadGrade), so one read can't break the list.
 */
export async function loadMyExcused(
  institutionId: string,
  examId: string,
  studentId: string,
): Promise<boolean> {
  try {
    const snap = await getDoc(excusedRef(institutionId, examId, studentId));
    return snap.exists();
  } catch (err) {
    reportError(err, { what: "an Excused mark", quiet: true });
    return false;
  }
}

/** Marks a student excused, or removes the mark, with its audit entry; then recomputes that student's average. */
export async function setExcused(p: {
  institutionId: string;
  exam: ExcusedExam;
  student: { studentId: string; studentName: string };
  excused: boolean;
  reason?: string;
  actor: { uid: string; name: string };
}): Promise<void> {
  const batch = writeBatch(db);
  const ref = excusedRef(p.institutionId, p.exam.id, p.student.studentId);
  if (p.excused)
    batch.set(
      ref,
      excusedFields({
        institutionId: p.institutionId,
        studentId: p.student.studentId,
        actor: p.actor,
        reason: p.reason,
        serverTime: serverTimestamp(),
      }),
    );
  else batch.delete(ref);
  batch.set(
    doc(institutionCollection(p.institutionId, "audit_log")),
    buildAuditEntry({
      institutionId: p.institutionId,
      eventType: "exam_edit",
      detail: examExcusedDetail({
        title: p.exam.title ?? "",
        className: p.exam.className,
        subjectName: p.exam.subjectName,
        studentName: p.student.studentName,
        excused: p.excused,
      }),
      targetUid: p.exam.id,
      targetName: p.exam.title ?? "",
      performedBy: p.actor.uid,
      performedByName: p.actor.name,
    }),
  );
  await batch.commit();
  await recomputeExamsAverage({
    institutionId: p.institutionId,
    classId: p.exam.classId,
    className: p.exam.className,
    subjectId: p.exam.subjectId,
    termId: p.exam.termId,
    departmentId: p.exam.departmentId,
    actor: p.actor,
    only: p.student,
  }).catch((err) => console.warn("Exams average not updated", err));
}
