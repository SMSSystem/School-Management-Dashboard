import { round1 } from "./examGradebookFields";
import { EXAMS_COLUMN_ID } from "./examGradebookChoice";

// The Exams column's averages (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG8, EG9, 4.4, PR EG-B1): each
// student's mean of their exam percentages, out of 100, kept in one `results` entry per student. Pure, so the counting
// rules are unit-tested; examsAverageSync.ts reads the exams, scores and roster, and writes the plan.

/** An exam that uses the Exams column. */
export type AveragedExam = {
  id: string;
  /** Finalized: every attempt graded and released, so a student with no score missed it (EG9, owner 2026-12-15). */
  finalized: boolean;
};

/** A released exam score in `results` (an exam's own entry, `exam_{examId}_{studentUid}`). */
export type ExamScore = {
  examId: string;
  studentId: string;
  studentName?: string;
  score: number;
  maxScore: number;
};

/** A student's average entry as stored. */
export type StoredAverage = {
  id: string;
  studentId: string;
  score: number;
  columnWeight?: number;
};

/** One exam's part in a student's average, for the average itself and, later, for Details. */
export type ExamPart =
  | { examId: string; kind: "scored"; percent: number }
  | { examId: string; kind: "missed" }
  | { examId: string; kind: "excused" }
  | { examId: string; kind: "pending" };

/** The id of a student's average entry: `examsavg_{gradebookId}_{studentUid}` (4.4). */
export const averageIdFor = (gradebookId: string, studentId: string) =>
  `examsavg_${gradebookId}_${studentId}`;

/**
 * What each exam counts for one student (EG9): a released score as its percentage; no score once the exam is
 * finalized, 0 (missed); an excused student, nothing; and no score before Finalize, nothing yet (the attempt may be
 * ungraded or unreleased). A score always wins over an Excused mark (spec 12), as on the results screen. `onRoster` is
 * false for a student no longer in the class: only their scores count.
 */
export function partsFor(
  studentId: string,
  exams: readonly AveragedExam[],
  scores: ReadonlyMap<string, ExamScore>,
  excused: ReadonlyMap<string, ReadonlySet<string>>,
  onRoster: boolean,
): ExamPart[] {
  return exams.map((exam): ExamPart => {
    const s = scores.get(`${exam.id}/${studentId}`);
    if (s && s.maxScore > 0)
      return {
        examId: exam.id,
        kind: "scored",
        percent: Math.min(100, (s.score / s.maxScore) * 100),
      };
    if (excused.get(exam.id)?.has(studentId))
      return { examId: exam.id, kind: "excused" };
    if (exam.finalized && onRoster) return { examId: exam.id, kind: "missed" };
    return { examId: exam.id, kind: "pending" };
  });
}

/** The average of the parts that count (EG8), rounded to one decimal place, or null when none counts yet. */
export function averageOf(parts: readonly ExamPart[]): number | null {
  const counted = parts.flatMap((p) =>
    p.kind === "scored" ? [p.percent] : p.kind === "missed" ? [0] : [],
  );
  if (counted.length === 0) return null;
  return round1(counted.reduce((sum, n) => sum + n, 0) / counted.length);
}

export type AveragePlan = {
  /** Averages to write: new entries, or entries whose score or weight changed. */
  set: {
    id: string;
    studentId: string;
    studentName: string;
    score: number;
    isNew: boolean;
  }[];
  /** Entries to delete: the student has no counted exam any more. */
  remove: string[];
};

/**
 * The writes that bring the stored averages up to date: only what changed, so a recompute with nothing new writes
 * nothing. `only` limits the plan to one student (after a single score or Excused mark changes).
 */
export function averagePlan(p: {
  gradebookId: string;
  columnWeight: number;
  exams: readonly AveragedExam[];
  scores: readonly ExamScore[];
  stored: readonly StoredAverage[];
  roster: readonly { uid: string; name: string }[];
  excused?: ReadonlyMap<string, ReadonlySet<string>>;
  only?: string;
}): AveragePlan {
  const examIds = new Set(p.exams.map((e) => e.id));
  const scores = new Map<string, ExamScore>();
  for (const s of p.scores)
    if (examIds.has(s.examId)) scores.set(`${s.examId}/${s.studentId}`, s);
  const stored = new Map(p.stored.map((a) => [a.studentId, a]));
  const names = new Map<string, string>();
  for (const s of p.scores)
    if (s.studentName) names.set(s.studentId, s.studentName);
  for (const r of p.roster) names.set(r.uid, r.name);
  const onRoster = new Set(p.roster.map((r) => r.uid));

  const students = new Set<string>([
    ...onRoster,
    ...[...scores.values()].map((s) => s.studentId),
    ...stored.keys(),
  ]);
  const plan: AveragePlan = { set: [], remove: [] };
  for (const studentId of students) {
    if (p.only !== undefined && studentId !== p.only) continue;
    const avg = averageOf(
      partsFor(
        studentId,
        p.exams,
        scores,
        p.excused ?? new Map(),
        onRoster.has(studentId),
      ),
    );
    const before = stored.get(studentId);
    if (avg === null) {
      if (before) plan.remove.push(before.id);
      continue;
    }
    if (
      before &&
      before.score === avg &&
      before.columnWeight === p.columnWeight
    )
      continue;
    plan.set.push({
      id: averageIdFor(p.gradebookId, studentId),
      studentId,
      studentName: names.get(studentId) ?? studentId,
      score: avg,
      isNew: !before,
    });
  }
  return plan;
}

/** The fields of a new average entry (4.4): every field a result has, with the Exams column's. */
export function newAverageFields(p: {
  institutionId: string;
  classId: string;
  className?: string;
  subjectId: string;
  termId: string;
  departmentId?: string;
  studentId: string;
  studentName: string;
  score: number;
  columnWeight: number;
  teacher: { uid: string; name: string };
  serverTime: unknown;
}): Record<string, unknown> {
  return {
    ...averageScoreFields(p.score, p.columnWeight),
    studentId: p.studentId,
    studentName: p.studentName,
    teacherId: p.teacher.uid,
    teacherName: p.teacher.name,
    classId: p.classId,
    className: p.className ?? "",
    termId: p.termId,
    institutionId: p.institutionId,
    departmentId: p.departmentId ?? "",
    subjectId: p.subjectId,
    assessmentName: "Exams average",
    assessmentType: "exam",
    createdAt: p.serverTime,
  };
}

/** The fields an average's update writes: only score and Gradebook fields, as EG17's rule allows. */
export function averageScoreFields(
  score: number,
  columnWeight: number,
): Record<string, unknown> {
  return {
    score,
    maxScore: 100,
    gradebookColumnId: EXAMS_COLUMN_ID,
    columnWeight,
    weight: columnWeight,
    source: "gradebook",
  };
}

/** What a Details cell says for one exam (EXAMS_IN_GRADEBOOK_SPEC.md 3.3, PR EG-B2). */
export function partLabel(part: ExamPart): string {
  if (part.kind === "scored") return `${round1(part.percent)}%`;
  if (part.kind === "missed") return "0 (missed)";
  if (part.kind === "excused") return "Excused";
  return "Not counted yet";
}

/**
 * The Details table of the Exams column: for each student, what each exam counts. `results` are the gradebook's
 * results as loaded; an exam's own scores are its entries with `examId` and no column. Students are the Gradebook's.
 */
export function detailsRows(p: {
  exams: readonly AveragedExam[];
  results: readonly {
    examId?: string;
    gradebookColumnId?: string;
    studentId: string;
    score: number;
    maxScore: number;
  }[];
  students: readonly { id: string; name: string }[];
  excused: ReadonlyMap<string, ReadonlySet<string>>;
}): {
  studentId: string;
  name: string;
  parts: ExamPart[];
  average: number | null;
}[] {
  const scores = new Map<string, ExamScore>();
  for (const r of p.results)
    if (r.examId && !r.gradebookColumnId)
      scores.set(`${r.examId}/${r.studentId}`, {
        examId: r.examId,
        studentId: r.studentId,
        score: Number(r.score),
        maxScore: Number(r.maxScore),
      });
  return p.students.map((s) => {
    const parts = partsFor(s.id, p.exams, scores, p.excused, true);
    return { studentId: s.id, name: s.name, parts, average: averageOf(parts) };
  });
}
