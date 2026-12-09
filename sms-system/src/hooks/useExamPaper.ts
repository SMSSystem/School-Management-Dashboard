import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { getDoc } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { actorName, staffFallback } from "@/lib/auditLog";
import { canManageExam, canViewExamContent } from "@/lib/examAccess";
import { summarizeActivity } from "@/lib/examActivity";
import { loadExamContent } from "@/lib/examContent";
import type { PackMap } from "@/lib/examImagePack";
import {
  downloadStudentPaper,
  paperDownloadError,
  paperPacksQuery,
} from "@/lib/examPaperDownload";
import {
  attemptFrom,
  gradeFrom,
  loadRoster,
  type LoadedAttempt,
  type ResultsExam,
} from "@/lib/examResultsData";
import type { GradeForRow } from "@/lib/examResultsRows";
import { institutionDoc, institutionSubdoc } from "@/lib/paths";
import { LIST_STALE_MS } from "@/lib/queryPolicies";
import { classifyError, describeError, reportError } from "@/lib/reportError";
import { naturalCompare } from "@/lib/sortByName";
import {
  EXAM_INTEGRITY_DEFAULT,
  type ExamIntegritySummary,
  type ExamKeyAnswers,
  type ExamPaperDocument,
  type ExamQuestion,
} from "@/types/exams";

/** A student in Previous / Next order. */
export type PaperStudent = { id: string; name: string };

type ExamPaperData = {
  exam: ResultsExam;
  questions: ExamQuestion[];
  key: ExamKeyAnswers;
  grade: GradeForRow | null;
  paper: ExamPaperDocument | null;
  /** The attempt, read only when there is no paper yet and the exam is not finalized. */
  attempt: LoadedAttempt | null;
  packs: PackMap;
};

type ExamPart = Pick<ExamPaperData, "exam" | "questions" | "key">;
type StudentPart = Pick<ExamPaperData, "grade" | "paper" | "attempt">;
type Person = Parameters<typeof canViewExamContent>[1];

/**
 * The exam, its questions and key, read once for every paper of the exam (Previous / Next reuse them; the picture packs
 * are their own cached entry, paperPacksQuery). The exam is checked before anything private is read; a refusal is a message, not an error to report.
 */
async function loadPaperExam(
  institutionId: string,
  examId: string,
  person: Person,
  queryClient: QueryClient,
): Promise<{ refused: string } | ExamPart> {
  const examSnap = await getDoc(institutionDoc(institutionId, "exams", examId));
  if (!examSnap.exists()) return { refused: "This exam could not be found." };
  const exam = { id: examSnap.id, ...examSnap.data() } as ResultsExam;
  if (exam.online !== true)
    return { refused: "This exam is not an online exam." };
  if (!canViewExamContent(exam, person))
    return { refused: "You do not have access to this exam's results." };
  // Start the picture packs now, beside the questions: the hook's packs query joins this fetch (same key) rather than
  // waiting for the questions first. Nothing private is read before the check above.
  void queryClient.prefetchQuery(paperPacksQuery(institutionId, exam));
  const content = await loadExamContent(institutionId, examId);
  return {
    exam,
    questions: content.questions?.items ?? [],
    key: content.key?.answers ?? {},
  };
}

/** One student's grade and paper, and the attempt when there is no paper yet and the exam is not finalized. */
async function loadPaperStudent(
  institutionId: string,
  examId: string,
  studentId: string,
  finalized: boolean,
): Promise<StudentPart> {
  const sub = (name: string) =>
    getDoc(institutionSubdoc(institutionId, "exams", examId, name, studentId));
  const [gradeSnap, paperSnap] = await Promise.all([
    sub("grades"),
    sub("papers"),
  ]);
  const paper = paperSnap.exists()
    ? (paperSnap.data() as ExamPaperDocument)
    : null;
  let attempt: LoadedAttempt | null = null;
  if (!paper && !finalized) {
    const attemptSnap = await sub("attempts");
    attempt = attemptSnap.exists() ? attemptFrom(attemptSnap.data()) : null;
  }
  return {
    grade: gradeSnap.exists() ? gradeFrom(gradeSnap.data()) : null,
    paper,
    attempt,
  };
}

type ExamResult = { refused: string } | ExamPart | undefined;

/** What the screen says instead of the paper, if anything. */
function paperError(
  valid: boolean,
  exam: ExamResult,
  examError: unknown,
  studentError: string | null,
): string | null {
  if (!valid) return "This paper could not be found.";
  if (exam && "refused" in exam) return exam.refused;
  if (examError)
    return describeError(classifyError(examError), "the student's paper");
  return studentError;
}

/** The activity report: kept on the grade, or worked out from the attempt before it is graded. */
function activityOf(data: ExamPaperData | null): ExamIntegritySummary | null {
  if (data?.grade?.integrity) return data.grade.integrity;
  const a = data?.attempt;
  if (!data || !a?.events) return null;
  return summarizeActivity({
    events: a.events,
    answeredAt: a.answeredAt,
    tabSwitches: a.tabSwitches,
    durationSeconds: ((data.exam.duration ?? 0) + (a.extraMinutes ?? 0)) * 60,
    preset: data.exam.integrity ?? EXAM_INTEGRITY_DEFAULT,
  });
}

/** One student's part, read again only when the student (or the exam) changes. */
function usePaperStudent(
  where: { institutionId: string; examId: string; studentId: string } | null,
  finalized: boolean | null,
): { student: { id: string; part: StudentPart } | null; error: string | null } {
  const [student, setStudent] = useState<{
    id: string;
    part: StudentPart;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const institutionId = where?.institutionId;
  const examId = where?.examId;
  const studentId = where?.studentId;
  useEffect(() => {
    if (!institutionId || !examId || !studentId || finalized === null) return;
    let cancelled = false;
    setError(null);
    loadPaperStudent(institutionId, examId, studentId, finalized).then(
      (part) => {
        if (!cancelled) setStudent({ id: studentId, part });
      },
      (err: unknown) => {
        if (cancelled) return;
        reportError(err, { what: "the student's paper" });
        setError(describeError(classifyError(err), "the student's paper"));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [institutionId, examId, studentId, finalized]);
  return { student, error };
}

/** Previous / Next: the results table's order when it was passed, or the class in name order (the cached roster). */
function usePaperOrder(
  order: readonly PaperStudent[] | undefined,
  institutionId: string | null | undefined,
  exam: ResultsExam | undefined,
  studentId: string | undefined,
) {
  const roster = useQuery({
    queryKey: ["examRoster", institutionId, exam?.classId, exam?.subjectId],
    queryFn: () => loadRoster(institutionId!, exam!.classId, exam!.subjectId),
    enabled: !order && !!exam && !!institutionId && institutionId !== "*",
    staleTime: LIST_STALE_MS,
  });
  const students: readonly PaperStudent[] = useMemo(
    () =>
      order ??
      [...(roster.data ?? [])]
        .map((s) => ({ id: s.uid, name: s.name }))
        .sort((a, b) => naturalCompare(a.name, b.name)),
    [order, roster.data],
  );
  const at = students.findIndex((s) => s.id === studentId);
  return {
    students,
    previous: at > 0 ? students[at - 1] : null,
    next: at >= 0 && at < students.length - 1 ? students[at + 1] : null,
  };
}

/**
 * Download PDF on the paper screen (EXAM_PAPER_REVIEW_SPEC.md §8.2): from what the screen holds, so no reads, and one
 * audit entry. Offered only to staff who manage the exam; a spectator views the paper and has no download.
 */
function usePaperPdf(data: ExamPaperData | null, activity: ExamIntegritySummary | null) {
  const { user, role, institutionId, displayName, departmentId } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canDownload =
    !!data &&
    !!user &&
    canManageExam(data.exam, { uid: user.uid, role, departmentId }) &&
    (!!data.paper || !!data.attempt);
  const download = useCallback(
    async (name: string) => {
      if (!data || !user || !institutionId || busy) return;
      setBusy(true);
      setError(null);
      try {
        await downloadStudentPaper(
          {
            institutionId,
            exam: data.exam,
            actor: { uid: user.uid, name: actorName(displayName, user.email, staffFallback(role)) },
          },
          {
            questions: data.questions,
            key: data.key,
            packs: data.packs,
            student: { name, grade: data.grade, paper: data.paper, attempt: data.attempt, activity },
          },
        );
      } catch (err) {
        reportError(err, { what: "the paper PDF", quiet: true });
        setError(paperDownloadError(err, "the paper PDF"));
      } finally {
        setBusy(false);
      }
    },
    [data, user, institutionId, busy, displayName, role, activity],
  );
  // A message about one student does not stay on the next.
  useEffect(() => setError(null), [data]);
  return { canDownload, busy, error, download };
}

// One student's paper for staff (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.1): the exam (refused before
// anything private is read, as the results screen does), its questions, key and picture packs, cached for the exam so
// Previous / Next read only the next student's grade and paper (or the attempt when there is no paper yet). Read only:
// a spectator sees the same. Previous / Next follow the results table's order, passed from it, or the class in name order.
export function useExamPaper(
  examId: string | undefined,
  studentId: string | undefined,
  order: readonly PaperStudent[] | undefined,
) {
  const { user, role, institutionId, departmentId } = useAuth();
  const queryClient = useQueryClient();
  const person = useMemo(
    () => ({ uid: user?.uid, role, departmentId }),
    [user?.uid, role, departmentId],
  );
  const where =
    examId && studentId && institutionId && institutionId !== "*"
      ? { institutionId, examId, studentId }
      : null;

  const examQuery = useQuery({
    queryKey: [
      "examPaperExam",
      institutionId,
      examId,
      person.uid,
      person.role,
      person.departmentId,
    ],
    queryFn: () => loadPaperExam(institutionId!, examId!, person, queryClient),
    enabled: where !== null,
    staleTime: LIST_STALE_MS,
  });
  const examPart =
    examQuery.data && !("refused" in examQuery.data) ? examQuery.data : null;
  const packsQuery = useQuery({
    ...paperPacksQuery(institutionId ?? "", examPart?.exam ?? { id: "" }),
    enabled: examPart !== null && !!institutionId,
  });
  const { student, error: studentError } = usePaperStudent(
    where,
    examPart ? examPart.exam.status === "finalized" : null,
  );

  const data: ExamPaperData | null = useMemo(
    () =>
      examPart && packsQuery.data && student && student.id === studentId
        ? { ...examPart, packs: packsQuery.data, ...student.part }
        : null,
    [examPart, packsQuery.data, student, studentId],
  );
  const error = paperError(
    where !== null,
    examQuery.data,
    examQuery.error ?? packsQuery.error,
    studentError,
  );
  const activity = useMemo(() => activityOf(data), [data]);
  const nav = usePaperOrder(order, institutionId, data?.exam, studentId);
  const pdf = usePaperPdf(data, activity);

  return {
    data,
    loading: !error && !data,
    error,
    activity,
    ...nav,
    pdf,
    srcOf: (image: { pack: number; id: string }) =>
      data?.packs[image.pack]?.images[image.id]?.data,
  };
}
