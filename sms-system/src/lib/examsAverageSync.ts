import {
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import {
  institutionCollection,
  institutionDoc,
  institutionSubcollection,
  institutionSubdoc,
} from "./paths";
import { loadRoster } from "./examResultsData";
import { EXAMS_COLUMN_ID } from "./examGradebookChoice";
import {
  averagePlan,
  averageScoreFields,
  newAverageFields,
  type AveragedExam,
  type ExamScore,
  type StoredAverage,
} from "./examsAverage";

// Recomputing a gradebook's Exams column (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 5.3, PR EG-B1): run by a
// staff browser after an Exams-column exam's scores change (release, sync, a grade or override, Finalize) or after
// such an exam is deleted. It reads the exams that use the column (one query), their scores and the stored averages
// (one query: the class's exam results), the roster (one query, skipped for one student) and the column (one read),
// then writes only the averages that changed. Every query has only equality filters, so none needs an index. Then each
// such exam's Excused marks (EG16, PR EG-B2): one query per exam, or one read per exam for one student. Drafts are
// skipped: a mark needs the exam closed, so a draft has none.

const WRITES_PER_BATCH = 450;

export type ExamsAverageScope = {
  institutionId: string;
  classId: string;
  className?: string;
  subjectId: string;
  termId: string;
  departmentId?: string;
  actor: { uid: string; name: string };
  /** One student only, after a change to that student's score. */
  only?: { studentId: string; studentName: string };
};

/** Recomputes the averages; returns how many entries it wrote or deleted. Nothing when the gradebook has no Exams column. */
export async function recomputeExamsAverage(
  s: ExamsAverageScope,
): Promise<number> {
  const gradebookId = `${s.classId}_${s.subjectId}_${s.termId}`;
  const sameGradebook = [
    where("classId", "==", s.classId),
    where("subjectId", "==", s.subjectId),
    where("termId", "==", s.termId),
  ];
  const [columnSnap, examsSnap, resultsSnap, roster] = await Promise.all([
    getDoc(
      institutionSubdoc(
        s.institutionId,
        "gradebooks",
        gradebookId,
        "columns",
        EXAMS_COLUMN_ID,
      ),
    ),
    getDocs(
      query(
        institutionCollection(s.institutionId, "exams"),
        ...sameGradebook,
        where("gradebookMode", "==", "exams_average"),
      ),
    ),
    getDocs(
      query(
        institutionCollection(s.institutionId, "results"),
        ...sameGradebook,
        where("assessmentType", "==", "exam"),
        ...(s.only ? [where("studentId", "==", s.only.studentId)] : []),
      ),
    ),
    s.only
      ? Promise.resolve([{ uid: s.only.studentId, name: s.only.studentName }])
      : loadRoster(s.institutionId, s.classId, s.subjectId),
  ]);
  if (!columnSnap.exists()) return 0;
  const columnWeight = Number(columnSnap.data().columnWeight) || 0;

  const exams: AveragedExam[] = examsSnap.docs.map((d) => ({
    id: d.id,
    finalized: d.data().status === "finalized",
  }));
  const excused = await loadExcusedMarks(
    s.institutionId,
    examsSnap.docs.filter((d) => d.data().status !== "draft").map((d) => d.id),
    s.only?.studentId,
  );
  const scores: ExamScore[] = [];
  const stored: StoredAverage[] = [];
  for (const d of resultsSnap.docs) {
    const r = d.data();
    if (d.id.startsWith("examsavg_"))
      stored.push({
        id: d.id,
        studentId: r.studentId,
        score: Number(r.score),
        columnWeight: r.columnWeight,
      });
    else if (typeof r.examId === "string" && !r.gradebookColumnId)
      scores.push({
        examId: r.examId,
        studentId: r.studentId,
        studentName: r.studentName,
        score: Number(r.score),
        maxScore: Number(r.maxScore),
      });
  }

  const plan = averagePlan({
    gradebookId,
    columnWeight,
    exams,
    scores,
    stored,
    roster,
    excused,
    only: s.only?.studentId,
  });
  const writes = [
    ...plan.set.map((a) => ({ kind: "set" as const, a })),
    ...plan.remove.map((id) => ({ kind: "remove" as const, id })),
  ];
  for (let i = 0; i < writes.length; i += WRITES_PER_BATCH) {
    const batch = writeBatch(db);
    for (const w of writes.slice(i, i + WRITES_PER_BATCH)) {
      if (w.kind === "remove") {
        batch.delete(institutionDoc(s.institutionId, "results", w.id));
        continue;
      }
      const ref = institutionDoc(s.institutionId, "results", w.a.id);
      if (w.a.isNew)
        batch.set(
          ref,
          newAverageFields({
            ...s,
            studentId: w.a.studentId,
            studentName: w.a.studentName,
            score: w.a.score,
            columnWeight,
            teacher: s.actor,
            serverTime: serverTimestamp(),
          }),
        );
      else batch.update(ref, averageScoreFields(w.a.score, columnWeight));
    }
    await batch.commit();
  }
  return writes.length;
}

/** examId → the students excused from it: a query per exam, or for one student a read per exam. */
async function loadExcusedMarks(
  institutionId: string,
  examIds: readonly string[],
  studentId?: string,
): Promise<Map<string, Set<string>>> {
  const entries = await Promise.all(
    examIds.map(async (examId): Promise<[string, Set<string>]> => {
      if (studentId) {
        const snap = await getDoc(
          institutionSubdoc(
            institutionId,
            "exams",
            examId,
            "excused",
            studentId,
          ),
        );
        return [examId, new Set(snap.exists() ? [studentId] : [])];
      }
      const snap = await getDocs(
        institutionSubcollection(institutionId, "exams", examId, "excused"),
      );
      return [examId, new Set(snap.docs.map((d) => d.id))];
    }),
  );
  return new Map(entries);
}
