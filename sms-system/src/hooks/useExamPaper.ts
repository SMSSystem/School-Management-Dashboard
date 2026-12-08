import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getDoc } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { canViewExamContent } from "@/lib/examAccess";
import { summarizeActivity } from "@/lib/examActivity";
import { loadExamContent, loadExamPacks } from "@/lib/examContent";
import type { PackMap } from "@/lib/examImagePack";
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

// One student's paper for staff (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.1): the exam (refused before
// anything private is read, as the results screen does), its questions and key, the student's grade and paper, or the
// attempt when there is no paper yet, and the picture packs when the exam has pictures. Read only: a spectator sees the
// same. Previous / Next follow the results table's order, passed from it, or the class in name order.
export function useExamPaper(
  examId: string | undefined,
  studentId: string | undefined,
  order: readonly PaperStudent[] | undefined,
) {
  const { user, role, institutionId, departmentId } = useAuth();
  const person = useMemo(
    () => ({ uid: user?.uid, role, departmentId }),
    [user?.uid, role, departmentId],
  );
  const [data, setData] = useState<ExamPaperData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!examId || !studentId || !institutionId || institutionId === "*") {
      setError("This paper could not be found.");
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const examSnap = await getDoc(
          institutionDoc(institutionId, "exams", examId),
        );
        if (!examSnap.exists())
          throw new Error("This exam could not be found.");
        const exam = { id: examSnap.id, ...examSnap.data() } as ResultsExam;
        if (exam.online !== true)
          throw new Error("This exam is not an online exam.");
        if (!canViewExamContent(exam, person))
          throw new Error("You do not have access to this exam's results.");
        const sub = (name: string) =>
          getDoc(
            institutionSubdoc(institutionId, "exams", examId, name, studentId),
          );
        const [content, gradeSnap, paperSnap, packs] = await Promise.all([
          loadExamContent(institutionId, examId),
          sub("grades"),
          sub("papers"),
          (exam.imagePacks ?? 0) > 0
            ? loadExamPacks(institutionId, examId)
            : Promise.resolve<PackMap>({}),
        ]);
        const paper = paperSnap.exists()
          ? (paperSnap.data() as ExamPaperDocument)
          : null;
        let attempt: LoadedAttempt | null = null;
        if (!paper && exam.status !== "finalized") {
          const attemptSnap = await sub("attempts");
          attempt = attemptSnap.exists()
            ? attemptFrom(attemptSnap.data())
            : null;
        }
        if (cancelled) return;
        setData({
          exam,
          questions: content.questions?.items ?? [],
          key: content.key?.answers ?? {},
          grade: gradeSnap.exists() ? gradeFrom(gradeSnap.data()) : null,
          paper,
          attempt,
          packs,
        });
        setError(null);
      } catch (err) {
        if (cancelled) return;
        const known =
          err instanceof Error &&
          /^(This exam|You do not have)/.test(err.message);
        if (!known) reportError(err, { what: "the student's paper" });
        setError(
          known
            ? (err as Error).message
            : describeError(classifyError(err), "the student's paper"),
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [examId, studentId, institutionId, person]);

  // The same cached query as the results screen, used only when the screen did not pass its order.
  const roster = useQuery({
    queryKey: [
      "examRoster",
      institutionId,
      data?.exam.classId,
      data?.exam.subjectId,
    ],
    queryFn: () =>
      loadRoster(institutionId!, data!.exam.classId, data!.exam.subjectId),
    enabled: !order && !!data && !!institutionId && institutionId !== "*",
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

  // The activity report: kept on the grade, or worked out from the attempt before it is graded.
  const activity: ExamIntegritySummary | null = useMemo(() => {
    if (data?.grade?.integrity) return data.grade.integrity;
    const a = data?.attempt;
    if (!a?.events) return null;
    return summarizeActivity({
      events: a.events,
      answeredAt: a.answeredAt,
      tabSwitches: a.tabSwitches,
      durationSeconds:
        ((data?.exam.duration ?? 0) + (a.extraMinutes ?? 0)) * 60,
      preset: data?.exam.integrity ?? EXAM_INTEGRITY_DEFAULT,
    });
  }, [data]);

  return {
    data,
    loading,
    error,
    activity,
    students,
    previous: at > 0 ? students[at - 1] : null,
    next: at >= 0 && at < students.length - 1 ? students[at + 1] : null,
    srcOf: (image: { pack: number; id: string }) =>
      data?.packs[image.pack]?.images[image.id]?.data,
  };
}
