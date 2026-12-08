import {
  getCountFromServer,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
} from "firebase/firestore";
import { db } from "./firebase";
import { institutionSubcollection, institutionSubdoc } from "./paths";
import { paperFields, planPapers } from "./examPaperLogic";
import {
  loadAttempts,
  type LoadedAttempt,
  type ResultsData,
} from "./examResultsData";
import type { GradingContext } from "./examGrading";

// Writing the students' papers (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §5). A grading run, a re-grade and
// a hand-entered score write the paper beside the grade; syncPapers fills in the rest: exams graded before papers
// existed (§5.3), papers left on an older key after a key fix (§5.4), and, at Finalize, every paper before any attempt
// is deleted (§5.5). Only staff who manage the exam write papers; a spectator never does.

// A paper is one write; the rules read only the person and the exam, which are cached, so a batch is not limited by
// its rule reads.
const PAPERS_PER_BATCH = 400;

type Writer = { set(ref: DocumentReference, data: DocumentData): unknown };

export const paperRef = (c: GradingContext, uid: string) =>
  institutionSubdoc(c.institutionId, "exams", c.exam.id, "papers", uid);

/** Queues the paper of one attempt, worked out with the exam's current key. */
export function addPaper(
  writer: Writer,
  c: GradingContext,
  data: Pick<ResultsData, "questions" | "key">,
  attempt: LoadedAttempt,
): void {
  writer.set(
    paperRef(c, attempt.studentId),
    paperFields({
      institutionId: c.institutionId,
      student: {
        studentId: attempt.studentId,
        studentName: attempt.studentName,
        classId: attempt.classId,
      },
      answers: attempt.answers,
      questions: data.questions,
      key: data.key,
      scoringMode: c.exam.scoringMode,
      keyRevision: c.exam.keyRevision ?? 1,
      writerUid: c.actor.uid,
      serverTime: serverTimestamp(),
    }),
  );
}

/**
 * Writes every missing or out-of-date paper. First a count and a query of papers on an older key (two reads); when
 * every finished attempt already has a current paper it stops there. Otherwise it reads the attempts (unless given)
 * and the papers, and writes what is missing. Returns how many papers it wrote. Throws on a failed write, so Finalize
 * stops before it deletes anything. `strict` (Finalize) skips the count check and always compares the papers with the
 * attempts student by student: a paper left from an attempt that was reset could make the count match while another
 * student's paper is missing.
 */
export async function syncPapers(
  c: GradingContext,
  data: ResultsData,
  attemptsIn?: readonly LoadedAttempt[],
  options: { strict?: boolean } = {},
): Promise<number> {
  const keyRevision = c.exam.keyRevision ?? 1;
  const papersRef = institutionSubcollection(
    c.institutionId,
    "exams",
    c.exam.id,
    "papers",
  );
  const nowMs = Date.now();
  const known = attemptsIn ?? data.attempts;
  if (!options.strict) {
    const [count, stale] = await Promise.all([
      getCountFromServer(papersRef),
      getDocs(query(papersRef, where("keyRevision", "<", keyRevision))),
    ]);
    const finished = known
      ? planPapers({ attempts: known, papers: new Map(), keyRevision, nowMs })
          .length
      : data.attemptCount;
    if (stale.empty && count.data().count >= finished) return 0;
  }

  const attempts = known ?? (await loadAttempts(c.institutionId, c.exam.id));
  const stored = await getDocs(papersRef);
  const papers = new Map(
    stored.docs.map((d) => [d.id, Number(d.data().keyRevision ?? 0)]),
  );
  const wanted = new Set(planPapers({ attempts, papers, keyRevision, nowMs }));
  const todo = attempts.filter((a) => wanted.has(a.studentId));
  for (let i = 0; i < todo.length; i += PAPERS_PER_BATCH) {
    const batch = writeBatch(db);
    for (const a of todo.slice(i, i + PAPERS_PER_BATCH))
      addPaper(batch, c, data, a);
    await batch.commit();
  }
  return todo.length;
}
