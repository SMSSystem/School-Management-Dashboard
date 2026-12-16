import { examRowInfo, millisOf } from './examListLogic';
import { reviewEntry, type ReviewEntry } from './examReview';
import {
  examsForStudent,
  scoreView,
  statusReads,
  studentExamState,
  type AttemptSummary,
  type ChildLike,
} from './examStudentLogic';
import type { ClassMembership } from './studentClasses';

// The rows of the student's and the parent's Exams list (docs/miscellaneous-specs/EXAMS_FEATURE_SPEC.md §4.5 and
// §4.6): one row per exam for a student, one per child per exam for a parent, with the status, the button and the
// released score. Pure and Firebase-free; the attempts and scores come in as maps the page has read.

export type ExamListDoc = {
  id: string;
  classId?: string;
  subjectId?: string;
  subjectName?: string;
  title?: string;
  date?: string;
  startTime?: string;
  duration?: number;
  valueType?: string;
  valueTypeLabel?: string;
  online?: boolean;
  status?: string;
  opensAt?: unknown;
  closesAt?: unknown;
  /** Students may review their paper (EXAM_PAPER_REVIEW_SPEC.md R11). */
  review?: boolean;
  /** In the Exams column, an exam may excuse a student (EXAMS_IN_GRADEBOOK_SPEC.md EG16). */
  gradebookMode?: string;
};

/** A released score; `releaseAtMs` opens the student's review (§6). */
export type GradeSummary = { score: number; maxScore: number; comment?: string; releaseAtMs?: number | null };

/** `${examId}:${studentUid}` — the key of both maps. */
export const statusKey = (examId: string, studentUid: string) => `${examId}:${studentUid}`;

export type StatusMaps = {
  /** undefined key: not read. null: read, and there is none. */
  attempts: ReadonlyMap<string, AttemptSummary | null>;
  grades: ReadonlyMap<string, GradeSummary | null>;
  /** The keys of students excused from an exam in the Exams column (EXAMS_IN_GRADEBOOK_SPEC.md 3.4, PR EG-B2). */
  excused?: ReadonlySet<string>;
};

export type Pair<T> = { exam: T; studentUid: string; child: { uid: string; name: string } | null };

type Who =
  | { role: 'student'; uid: string; membership: ClassMembership | null | undefined }
  | { role: 'parent'; children: readonly ChildLike[] };

/** Which exams belong in the list, and for whom: a student's own, or each of a parent's children. */
export function listPairs<T extends ExamListDoc>(exams: readonly T[], who: Who): Pair<T>[] {
  if (who.role === 'student') {
    return examsForStudent(exams, who.membership).map((exam) => ({ exam, studentUid: who.uid, child: null }));
  }
  return who.children.flatMap((child) =>
    examsForStudent(exams, child).map((exam) => ({ exam, studentUid: child.uid, child: { uid: child.uid, name: child.name } })),
  );
}

/** The reads worth making for these rows (see statusReads): a parent never reads an attempt. */
export function statusTargets<T extends ExamListDoc>(
  pairs: readonly Pair<T>[],
  role: 'student' | 'parent',
  nowMs: number,
): { examId: string; studentUid: string; attempt: boolean; grade: boolean; excused: boolean }[] {
  return pairs.flatMap((p) => {
    const reads = statusReads(p.exam, nowMs);
    const attempt = role === 'student' && reads.attempt;
    // An Excused mark is read only for a closed exam in the Exams column, and only when no score was released.
    const closes = millisOf(p.exam.closesAt);
    const excused = reads.grade && p.exam.gradebookMode === 'exams_average' && closes !== undefined && nowMs > closes;
    return attempt || reads.grade ? [{ examId: p.exam.id, studentUid: p.studentUid, attempt, grade: reads.grade, excused }] : [];
  });
}

export type StudentListRow<T> = {
  key: string;
  exam: T;
  child: { uid: string; name: string } | null;
  title: string;
  online: boolean;
  /** The chip: a student's own status, a parent's Scheduled / Open / Closed, null for a schedule-only exam. */
  status: string | null;
  /** What the button does (students only). */
  action: 'start' | 'resume' | 'view' | null;
  result: ReturnType<typeof scoreView>;
  /** The student's review of their paper (students only): open, opening later, or none. */
  review: ReviewEntry;
};

/** The rows, most recent date first, then by child name. */
export function studentListRows<T extends ExamListDoc>(
  pairs: readonly Pair<T>[],
  role: 'student' | 'parent',
  maps: StatusMaps,
  nowMs: number,
): StudentListRow<T>[] {
  const rows = pairs.map((p): StudentListRow<T> => {
    const key = statusKey(p.exam.id, p.studentUid);
    const info = examRowInfo(p.exam, nowMs, 'student_parent');
    const grade = maps.grades.get(key) ?? null;
    const result = scoreView(grade);
    const base = { key: p.child ? key : p.exam.id, exam: p.exam, child: p.child, title: info.title, online: info.online, result, review: null };
    if (!info.online) return { ...base, status: null, action: null };
    const excused = !result && maps.excused?.has(key) === true;
    if (role === 'parent') return { ...base, status: result ? 'Result released' : excused ? 'Excused' : info.status, action: null };
    const state = studentExamState({ exam: p.exam, attempt: maps.attempts.get(key), released: result !== null, nowMs });
    if (excused) return { ...base, status: 'Excused', action: state.action, review: null };
    const review = grade ? reviewEntry({ review: p.exam.review, closesAtMs: millisOf(p.exam.closesAt), releaseAtMs: grade.releaseAtMs }, nowMs) : null;
    return { ...base, status: state.label, action: state.action, review };
  });
  return rows.sort((a, b) => (b.exam.date ?? '').localeCompare(a.exam.date ?? '') || (a.child?.name ?? '').localeCompare(b.child?.name ?? ''));
}
