// Teacher grading write flow — ASSIGNMENTS_FEATURE_SPEC.md §4.3
// (Implementation Order step 6). One client-side batch per grade entry:
// the SubmissionDocument's grade fields, the SubmissionTombstoneDocument's
// wasGraded flip, and a `results` write — mirroring list/gradebook/index.tsx's
// own performSave() exactly when gradingMode === 'gradebook', or a plain
// coursework result (picked up automatically by generateReportCard.ts's
// computeCWGrade() path) when 'standalone'.

import { getDoc, getDocs, query, serverTimestamp, Timestamp, where, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import type { AssignmentDocument } from './firebase';
import { institutionCollection, institutionDoc, institutionSubdoc } from './paths';
import { rubricToFreeze, saveWithFreezeRetry } from './rubricFreeze';
import { errorCode } from './reportError';
import { upsertResult } from './resultUpsert';
import { feedbackAndRubricFields } from './gradeFields';
import { gradebookIdOf } from './gradebookLogic';
import { submittedAtMs } from './submissionChecks';
import { gradeFilesDeleteAtMs } from './submissionUpload/fileRemoval';
import type { RubricScoring } from './rubricScoring';
import type { FrozenRubric, RubricCriterion } from '@/types/assessment';

export type GradeSubmissionParams = {
  institutionId: string;
  assignment: AssignmentDocument & { id: string };
  studentId: string;
  studentName: string;
  score: number;
  maxScore: number;
  feedback?: string;
  graderId: string;
  graderName: string;
  // The rubric the page shows, so the first grade can freeze its grid on the assignment (rubricFreeze.ts).
  rubric?: { title?: string; description?: string; criteria?: RubricCriterion[] } | null;
  // The rubric scores: written when set, removed when null (a grid was shown and not used), and left as they are when
  // undefined (no grid was shown, for instance because it hadn't loaded).
  rubricScoring?: RubricScoring | null;
  // True when the submission's files are already removed: their removal date then stays as the day they went.
  filesRemoved?: boolean;
};

export async function gradeSubmission(params: GradeSubmissionParams): Promise<void> {
  const {
    institutionId,
    assignment,
    studentId,
    studentName,
    score,
    maxScore,
    feedback,
    graderId,
    graderName,
    rubric,
    rubricScoring,
    filesRemoved,
  } = params;

  const baseResultFields = {
    studentId,
    studentName,
    classId: assignment.classId,
    className: assignment.className,
    termId: assignment.termId,
    institutionId,
    subjectId: assignment.subjectId,
    assessmentName: assignment.title ?? assignment.subjectName,
    assessmentType: 'coursework' as const,
    score,
    maxScore,
    teacherId: graderId,
    teacherName: graderName,
    departmentId: assignment.departmentId ?? '',
    assignmentId: assignment.id,
  };

  // All reads happen before any batch.set/update is queued below — a batch
  // can't interleave reads with its own pending writes.
  let existingResultId: string | null;
  let gradebookExtraFields: { weight: number; columnWeight: number; gradebookColumnId: string; source: 'gradebook' } | null = null;

  if (assignment.gradingMode === 'gradebook' && assignment.gradebookColumnId) {
    const gradebookId = gradebookIdOf(assignment.classId, assignment.subjectId, assignment.termId) ?? '';
    const columnSnap = await getDoc(
      institutionSubdoc(institutionId, 'gradebooks', gradebookId, 'columns', assignment.gradebookColumnId),
    );
    const columnWeight = (columnSnap.data()?.columnWeight as number | undefined) ?? 0;
    gradebookExtraFields = {
      weight: columnWeight,
      columnWeight,
      gradebookColumnId: assignment.gradebookColumnId,
      source: 'gradebook',
    };

    const existingSnap = await getDocs(
      query(
        institutionCollection(institutionId, 'results'),
        where('gradebookColumnId', '==', assignment.gradebookColumnId),
        where('studentId', '==', studentId),
      ),
    );
    existingResultId = existingSnap.empty ? null : existingSnap.docs[0].id;
  } else {
    const existingSnap = await getDocs(
      query(
        institutionCollection(institutionId, 'results'),
        where('assignmentId', '==', assignment.id),
        where('studentId', '==', studentId),
      ),
    );
    existingResultId = existingSnap.empty ? null : existingSnap.docs[0].id;
  }

  const resultFields = gradebookExtraFields
    ? { ...baseResultFields, ...gradebookExtraFields }
    : baseResultFields;

  await saveGradeWithRubricAndDate({
    institutionId,
    assignment,
    rubric,
    filesRemoved,
    commit: (frozen, filesDeleteAt) =>
      commitGrade({
        institutionId, assignmentId: assignment.id, studentId, score, maxScore, feedback, rubricScoring, graderId,
        graderName, frozen, existingResultId, resultFields, filesDeleteAt,
      }),
  });
}

/**
 * Saves a grade's batch (a student's, or a group's, groupGrading.ts) with the rubric's freeze and the files' date.
 * The first grade keeps the rubric's grid in the assignment's rubric/frozen document and marks the assignment, in
 * the same batch, so later edits to the shared rubric don't change how this work was marked (firestore.rules
 * allows it once). Another grader may have frozen it first: then the grade is saved again without the freeze.
 * The files go 14 days after this grade, or at the term's end if sooner (S9, S12). The rules check the date against
 * the server's time, so it comes from the device's clock corrected by the server's offset, worked out at the commit.
 */
export async function saveGradeWithRubricAndDate(p: {
  institutionId: string;
  assignment: AssignmentDocument & { id: string };
  rubric?: { title?: string; description?: string; criteria?: RubricCriterion[] } | null;
  filesRemoved?: boolean;
  commit: (frozen: Omit<FrozenRubric, 'frozenAt'> | null, filesDeleteAt: Timestamp | null) => Promise<void>;
}): Promise<void> {
  const { assignment } = p;
  const freeze = rubricToFreeze(assignment, p.rubric);
  const assignmentRef = institutionDoc(p.institutionId, 'assignments', assignment.id);
  const { fetchServerOffset } = await import('./examAttemptSession');
  const offset = await fetchServerOffset();
  const termEndAtMs = assignment.termEndAt ? assignment.termEndAt.toMillis() : null;
  const save = (withDate: boolean) =>
    saveWithFreezeRetry(
      freeze,
      (frozen) =>
        p.commit(
          frozen,
          withDate ? Timestamp.fromMillis(gradeFilesDeleteAtMs(submittedAtMs(Date.now(), offset), termEndAtMs)) : null,
        ),
      async () => Boolean((await getDoc(assignmentRef)).data()?.rubricFrozenAt),
    );
  await (p.filesRemoved ? save(false) : saveGradeKeepingDate(save));
}

/**
 * Saves with the files' removal date, and once more without it if the rules refuse: a device clock too far from the
 * server's, with no offset to correct it, must not stop a teacher grading. The files then keep their earlier date,
 * which is never past the term's end. Any other refusal fails again and is thrown.
 */
async function saveGradeKeepingDate(save: (withDate: boolean) => Promise<void>): Promise<void> {
  try {
    await save(true);
  } catch (err) {
    if (errorCode(err) !== 'permission-denied') throw err;
    await save(false);
  }
}


// One grade's batch: the submission's grade, the tombstone, the result, and (at the first grade) the frozen rubric.
async function commitGrade(p: {
  institutionId: string;
  assignmentId: string;
  studentId: string;
  score: number;
  maxScore: number;
  feedback?: string;
  rubricScoring?: RubricScoring | null;
  graderId: string;
  graderName: string;
  frozen: Omit<FrozenRubric, 'frozenAt'> | null;
  existingResultId: string | null;
  resultFields: Record<string, unknown>;
  filesDeleteAt: Timestamp | null;
}): Promise<void> {
  const { institutionId, studentId, score, maxScore, feedback, rubricScoring, graderId, graderName, frozen, existingResultId, resultFields } = p;
  const assignment = { id: p.assignmentId };
  const assignmentRef = institutionDoc(institutionId, 'assignments', assignment.id);
  const batch = writeBatch(db);

  batch.update(institutionSubdoc(institutionId, 'assignments', assignment.id, 'submissions', studentId), {
    grade: score,
    maxGrade: maxScore,
    ...feedbackAndRubricFields(feedback, rubricScoring),
    gradedBy: graderId,
    gradedByName: graderName,
    gradedAt: serverTimestamp(),
    status: 'graded',
    ...(p.filesDeleteAt && { filesDeleteAt: p.filesDeleteAt }),
  });

  batch.update(
    institutionSubdoc(institutionId, 'assignments', assignment.id, 'submissionTombstones', studentId),
    { wasGraded: true },
  );

  if (frozen) {
    batch.set(institutionSubdoc(institutionId, 'assignments', assignment.id, 'rubric', 'frozen'), {
      ...frozen,
      frozenAt: serverTimestamp(),
    });
    batch.update(assignmentRef, { rubricFrozenAt: serverTimestamp(), rubricFrozenTitle: frozen.title });
  }

  upsertResult(batch, db, institutionId, existingResultId, resultFields);

  await batch.commit();
}
