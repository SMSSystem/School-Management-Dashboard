import { deleteField, doc, documentId, getCountFromServer, getDoc, getDocs, query, updateDoc, where, writeBatch, type DocumentReference, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { buildAuditEntry } from './auditLog';
import { institutionCollection, institutionDoc, institutionSubcollection, institutionSubdoc } from './paths';
import { chunkOperations } from './deleteUserData';
import {
  EXAM_FIXED_DOCUMENTS,
  examDeleteBlockReason,
  sittingNow,
  type ExamDeleteCounts,
  type SittingAttempt,
} from './examDeleteLogic';
import { examDeleteDetail } from './teacherAudit';
import type { ExamActor } from './examContent';
import { columnAfterExamDelete } from './examGradebookChoice';
import { recomputeExamsAverage } from './examsAverageSync';
import type { ExamGradebookMode } from '@/types/exams';

// The reads and writes behind the Delete button of an online exam (docs/miscellaneous-specs/EXAMS_FEATURE_SPEC.md §6.9;
// the pure rules are in examDeleteLogic.ts). Firestore does not cascade, so the questions, the key and every student's
// attempt, grade and extra-time document are deleted first, in batches, and the exam document goes LAST in one batch
// with its audit entry: the rules read the exam before they allow a write under it, and a failure part-way leaves the
// exam in the list so the button can simply be pressed again. The `results` entries the exam produced are the academic
// record and are never touched.

/** Delete is refused because students are still sitting the exam; the message is for the administrator. */
export class ExamDeleteBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExamDeleteBlockedError';
  }
}

const attemptsOf = (institutionId: string, examId: string) => institutionSubcollection(institutionId, 'exams', examId, 'attempts');

function sittingOf(docs: readonly QueryDocumentSnapshot[]): SittingAttempt[] {
  return docs.map((d) => {
    const data = d.data() as { status?: string; deadlineAt?: { toMillis?: () => number } };
    return { status: data.status ?? '', deadlineAtMs: data.deadlineAt?.toMillis?.() };
  });
}

/**
 * What the confirmation shows: how many attempts, grades, extra-time entries and papers go with the exam (aggregate
 * reads) and how many students are still sitting it (one read per attempt still in progress).
 */
export async function loadExamDeletePreflight(
  institutionId: string,
  examId: string,
  nowMs: number = Date.now(),
): Promise<{ counts: ExamDeleteCounts; sitting: number }> {
  const [attempts, grades, accommodations, papers, packs, inProgress] = await Promise.all([
    getCountFromServer(attemptsOf(institutionId, examId)),
    getCountFromServer(institutionSubcollection(institutionId, 'exams', examId, 'grades')),
    getCountFromServer(institutionSubcollection(institutionId, 'exams', examId, 'accommodations')),
    getCountFromServer(institutionSubcollection(institutionId, 'exams', examId, 'papers')),
    // The picture packs are the documents of `content` whose id starts with images_ (one aggregate read, no download).
    getCountFromServer(
      query(institutionSubcollection(institutionId, 'exams', examId, 'content'), where(documentId(), '>=', 'images_'), where(documentId(), '<', 'images`')),
    ),
    getDocs(query(attemptsOf(institutionId, examId), where('status', '==', 'in_progress'))),
  ]);
  return {
    counts: {
      attempts: attempts.data().count,
      grades: grades.data().count,
      accommodations: accommodations.data().count,
      imagePacks: packs.data().count,
      papers: papers.data().count,
    },
    sitting: sittingNow(sittingOf(inProgress.docs), nowMs),
  };
}

/**
 * Deletes an exam. An online exam's questions, pictures, key, attempts, grades, extra-time entries and papers go first (refused, before
 * anything is deleted, while a student is still sitting it), then the exam with an `exam_edit` entry. A schedule-only
 * exam is the exam document and the entry alone.
 */
export async function deleteExamCascade(p: { institutionId: string; examId: string; actor: ExamActor; nowMs?: number }): Promise<void> {
  const examRef = institutionDoc(p.institutionId, 'exams', p.examId);
  const snap = await getDoc(examRef);
  if (!snap.exists()) return;
  const exam = snap.data() as {
    title?: string;
    className?: string;
    subjectName?: string;
    online?: boolean;
    classId?: string;
    subjectId?: string;
    termId?: string;
    departmentId?: string;
    status?: string;
    gradebookMode?: ExamGradebookMode;
    gradebookColumnId?: string;
  };
  const online = exam.online === true;

  const refs: DocumentReference[] = [];
  let attempts = 0;
  let grades = 0;
  if (online) {
    const [attemptDocs, gradeDocs, accommodationDocs, paperDocs, contentDocs, excusedDocs] = await Promise.all([
      getDocs(attemptsOf(p.institutionId, p.examId)),
      getDocs(institutionSubcollection(p.institutionId, 'exams', p.examId, 'grades')),
      getDocs(institutionSubcollection(p.institutionId, 'exams', p.examId, 'accommodations')),
      getDocs(institutionSubcollection(p.institutionId, 'exams', p.examId, 'papers')),
      // Every document of `content`: the questions and the picture packs, including packs a failed save left behind.
      getDocs(institutionSubcollection(p.institutionId, 'exams', p.examId, 'content')),
      // Excused marks (EXAMS_IN_GRADEBOOK_SPEC.md EG16): only an Exams-column exam has any.
      exam.gradebookMode === 'exams_average'
        ? getDocs(institutionSubcollection(p.institutionId, 'exams', p.examId, 'excused'))
        : Promise.resolve(null),
    ]);
    const blocked = examDeleteBlockReason(sittingNow(sittingOf(attemptDocs.docs), p.nowMs ?? Date.now()));
    if (blocked) throw new ExamDeleteBlockedError(blocked);
    attempts = attemptDocs.size;
    grades = gradeDocs.size;
    const unique = new Map<string, DocumentReference>();
    for (const ref of [
      ...EXAM_FIXED_DOCUMENTS.map((f) => institutionSubdoc(p.institutionId, 'exams', p.examId, f.collection, f.id)),
      ...contentDocs.docs.map((d) => d.ref),
    ]) {
      unique.set(ref.path, ref);
    }
    refs.push(
      ...unique.values(),
      ...attemptDocs.docs.map((d) => d.ref),
      ...gradeDocs.docs.map((d) => d.ref),
      ...accommodationDocs.docs.map((d) => d.ref),
      ...paperDocs.docs.map((d) => d.ref),
      ...(excusedDocs?.docs.map((d) => d.ref) ?? []),
    );
  }

  for (const group of chunkOperations(refs)) {
    const batch = writeBatch(db);
    for (const ref of group) batch.delete(ref);
    await batch.commit();
  }

  const last = writeBatch(db);
  last.delete(examRef);
  last.set(
    doc(institutionCollection(p.institutionId, 'audit_log')),
    buildAuditEntry({
      institutionId: p.institutionId,
      eventType: 'exam_edit',
      detail: examDeleteDetail({ title: exam.title ?? '', className: exam.className, subjectName: exam.subjectName, online, attempts, grades }),
      targetUid: p.examId,
      targetName: exam.title ?? '',
      performedBy: p.actor.uid,
      performedByName: p.actor.name,
    }),
  );
  await last.commit();
  await freeGradebookColumn(p.institutionId, exam);
  await dropFromExamsAverage(p.institutionId, exam, p.actor);
}

/**
 * Recomputes the Exams averages without a deleted Exams-column exam (owner, 2026-12-15): its scores stay as plain exam
 * results, and the averages show the exams left. Best-effort after the delete, as freeing a column is. A draft never
 * had scores, so deleting one reads nothing more.
 */
async function dropFromExamsAverage(
  institutionId: string,
  exam: { classId?: string; className?: string; subjectId?: string; termId?: string; departmentId?: string; status?: string; gradebookMode?: ExamGradebookMode },
  actor: ExamActor,
): Promise<void> {
  if (exam.gradebookMode !== 'exams_average' || exam.status === 'draft' || !exam.classId || !exam.subjectId || !exam.termId) return;
  await recomputeExamsAverage({
    institutionId,
    classId: exam.classId,
    className: exam.className,
    subjectId: exam.subjectId,
    termId: exam.termId,
    departmentId: exam.departmentId,
    actor: { uid: actor.uid, name: actor.name },
  }).catch((err) => console.warn('Exams average not updated after the delete', err));
}

/**
 * Frees the Gradebook column the deleted exam used (EXAMS_IN_GRADEBOOK_SPEC.md EG11, EG12), best-effort after the
 * delete: a column already gone, or a write the rules refuse, never undoes it.
 */
async function freeGradebookColumn(institutionId: string, exam: Parameters<typeof columnAfterExamDelete>[0]): Promise<void> {
  const plan = columnAfterExamDelete(exam);
  if (!plan) return;
  const ref = institutionSubdoc(institutionId, 'gradebooks', plan.gradebookId, 'columns', plan.columnId);
  await updateDoc(ref, plan.unmark ? { examId: deleteField(), scheduledExam: deleteField() } : { examDeleted: true }).catch(() => undefined);
}
