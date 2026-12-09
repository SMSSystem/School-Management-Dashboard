import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { getDoc } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { loadAttemptPack, loadGrade } from "@/lib/examAttemptSession";
import { loadExamQuestions } from "@/lib/examContent";
import { isImageDataUrl } from "@/lib/examPictureLoad";
import { millisOf } from "@/lib/examListLogic";
import {
  reviewEntry,
  reviewOpensAt,
  reviewRefetchDelay,
} from "@/lib/examReview";
import { institutionDoc, institutionSubdoc } from "@/lib/paths";
import { LIST_STALE_MS } from "@/lib/queryPolicies";
import { classifyError, describeError, errorCode } from "@/lib/reportError";
import type {
  ExamDocument,
  ExamGradeDocument,
  ExamPaperDocument,
  ExamQuestion,
} from "@/types/exams";

// A student's review of their own paper (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.4). It reads the exam
// and the student's own released grade first; only when the review is open does it read the paper, the questions and the
// picture packs the questions use (each by id, as the rules allow a student). Cached for the exam like the other lists.
// About 4 reads plus one per pack, each with the rule's own reads of the exam and the grade.

type ExamReviewData =
  | { state: "shut"; message: string }
  | {
      state: "later";
      exam: ReviewExam;
      grade: ExamGradeDocument;
      opensAtMs: number;
      /** The device clock said open but the server refused: it opens in a moment. */
      soon: boolean;
    }
  | {
      state: "open";
      exam: ReviewExam;
      grade: ExamGradeDocument;
      paper: ExamPaperDocument | null;
      questions: ExamQuestion[];
      /** `${pack}:${imageId}` → the picture's data URL; a pack that could not be read is left out. */
      pictures: ReadonlyMap<string, string>;
    };

type ReviewExam = ExamDocument & { id: string };

export const reviewPictureKey = (image: { pack: number; id: string }) =>
  `${image.pack}:${image.id}`;

async function loadPictures(
  institutionId: string,
  examId: string,
  questions: readonly ExamQuestion[],
): Promise<Map<string, string>> {
  const packs = [
    ...new Set(
      questions.flatMap((q) =>
        q.image && !q.image.decorative ? [q.image.pack] : [],
      ),
    ),
  ];
  const pictures = new Map<string, string>();
  await Promise.all(
    packs.map(async (pack) => {
      try {
        const images = await loadAttemptPack(institutionId, examId, pack);
        for (const [id, img] of Object.entries(images))
          if (isImageDataUrl(img.data))
            pictures.set(reviewPictureKey({ pack, id }), img.data);
      } catch {
        // A missing pack shows "The picture could not be loaded." under its question; the rest still shows.
      }
    }),
  );
  return pictures;
}

async function loadReview(
  institutionId: string,
  examId: string,
  uid: string,
): Promise<ExamReviewData> {
  const examSnap = await getDoc(institutionDoc(institutionId, "exams", examId));
  if (!examSnap.exists())
    return { state: "shut", message: "This exam could not be found." };
  const exam = { id: examSnap.id, ...examSnap.data() } as ReviewExam;
  if (exam.online !== true)
    return { state: "shut", message: "This exam is not an online exam." };
  if (exam.review !== true)
    return {
      state: "shut",
      message: "Your teacher has not turned on review for this exam.",
    };
  const grade = await loadGrade(institutionId, examId, uid);
  if (!grade)
    return {
      state: "shut",
      message:
        "Your score has not been released yet, so there is nothing to review.",
    };
  const times = {
    review: exam.review,
    closesAtMs: millisOf(exam.closesAt),
    releaseAtMs: grade.releaseAt?.toMillis() ?? null,
  };
  const entry = reviewEntry(times, Date.now());
  if (!entry)
    return {
      state: "shut",
      message:
        "Your score has not been released yet, so there is nothing to review.",
    };
  if (!entry.open)
    return {
      state: "later",
      exam,
      grade,
      opensAtMs: entry.opensAtMs,
      soon: false,
    };
  let paperSnap, questionsDoc;
  try {
    [paperSnap, questionsDoc] = await Promise.all([
      getDoc(institutionSubdoc(institutionId, "exams", examId, "papers", uid)),
      loadExamQuestions(institutionId, examId),
    ]);
  } catch (err) {
    // A device clock ahead of the server's: the rules (on server time) have not opened the review yet.
    if (errorCode(err) === "permission-denied")
      return {
        state: "later",
        exam,
        grade,
        opensAtMs: reviewOpensAt(times) ?? Date.now(),
        soon: true,
      };
    throw err;
  }
  const questions = questionsDoc?.items ?? [];
  return {
    state: "open",
    exam,
    grade,
    paper: paperSnap.exists() ? (paperSnap.data() as ExamPaperDocument) : null,
    questions,
    pictures: await loadPictures(institutionId, examId, questions),
  };
}

export function useExamReview(examId: string | undefined) {
  const { user, institutionId } = useAuth();
  const uid = user?.uid;
  const enabled = !!examId && !!uid && !!institutionId && institutionId !== "*";
  const query = useQuery({
    queryKey: ["examReview", institutionId, examId, uid],
    queryFn: () => loadReview(institutionId!, examId!, uid!),
    enabled,
    staleTime: LIST_STALE_MS,
  });
  // While the review is not open yet, read again once it opens, so the student does not wait out the cache (§8.4).
  const data = query.data;
  const { refetch } = query;
  useEffect(() => {
    if (data?.state !== "later") return;
    const delay = reviewRefetchDelay(data, Date.now());
    if (delay === null) return;
    const timer = setTimeout(() => void refetch(), delay);
    return () => clearTimeout(timer);
  }, [data, refetch]);
  return {
    data: query.data ?? null,
    loading: enabled && query.isLoading,
    error: query.error
      ? describeError(classifyError(query.error), "your paper")
      : null,
  };
}
