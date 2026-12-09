import { createElement } from "react";
import { addDoc, getDocs } from "firebase/firestore";
import { buildAuditEntry } from "./auditLog";
import { saveBlob } from "./downloadFile";
import { loadExamPacks } from "./examContent";
import type { PackMap } from "./examImagePack";
import {
  classPdfStudents,
  coverFigures,
  paperPdfFileName,
  type CoverFigures,
} from "./examPaperPdfLogic";
import {
  examPdfSubtitle,
  paperPdfView,
  type PaperPdfStudent,
  type PaperPdfView,
} from "./examPaperPdfView";
import type { ResultsExam } from "./examResultsData";
import type { GradeForRow } from "./examResultsRows";
import { institutionCollection, institutionSubcollection } from "./paths";
import { LIST_STALE_MS } from "./queryPolicies";
import { classifyError, describeError } from "./reportError";
import { examPaperDownloadDetail } from "./teacherAudit";
import type {
  ExamKeyAnswers,
  ExamPaperDocument,
  ExamQuestion,
} from "@/types/exams";

// Downloading students' exam papers as a PDF (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.2, R27). Staff who
// manage the exam only; a spectator views papers on screen and has no download. The PDF is made in the browser, then
// the download is written to the audit log, and only then is the file saved: when the entry cannot be written, no file
// is saved (the owner's choice, 2026-12-08). The PDF engine, the document and the picture step load on the first
// download, so none of them is in the results or paper screen's own chunk.

export type PaperDownloadContext = {
  institutionId: string;
  exam: ResultsExam;
  actor: { uid: string; name: string };
};

/** Thrown when the audit entry could not be written, so the file was not saved. */
class PaperDownloadNotRecordedError extends Error {
  constructor(cause: unknown) {
    super(
      `The download could not be recorded, so the file was not saved. ${describeError(classifyError(cause), "the download record")}`,
    );
    this.name = "PaperDownloadNotRecordedError";
  }
}

/** The message for a failed download: the not-recorded message as it is, any other failure in plain words. */
export function paperDownloadError(err: unknown, what: string): string {
  return err instanceof PaperDownloadNotRecordedError
    ? err.message
    : describeError(classifyError(err), what);
}

async function renderPdf(
  c: PaperDownloadContext,
  p: {
    views: PaperPdfView[];
    questions: readonly ExamQuestion[];
    packs: PackMap;
    cover?: CoverFigures;
  },
): Promise<Blob> {
  const [
    { pdf, Font },
    { default: ExamPaperPDF },
    { pdfImageSources },
    { registerPaperFont, forgetPaperFont },
  ] = await Promise.all([
    import("@react-pdf/renderer"),
    import("@/components/exam/paper/ExamPaperPDF"),
    import("./examPaperPdfImages"),
    import("./examPaperPdfFont"),
  ]);
  registerPaperFont(Font);
  const images = await pdfImageSources(p.packs, p.questions);
  const document = createElement(ExamPaperPDF, {
    exam: {
      title: c.exam.title,
      subtitle: examPdfSubtitle(c.exam),
      teacherName: c.exam.teacherName,
    },
    views: p.views,
    images,
    cover: p.cover,
  }) as unknown as Parameters<typeof pdf>[0];
  try {
    return await pdf(document).toBlob();
  } catch (err) {
    // The PDF engine keeps a failed font download for the rest of the page's life; forgetting the fonts lets the next
    // press fetch them again (a brief network drop would otherwise break every later paper PDF until a reload).
    forgetPaperFont(Font);
    throw err;
  }
}

/** Writes the download to the audit log, then saves the file. A failed entry saves nothing. */
async function recordThenSave(
  c: PaperDownloadContext,
  blob: Blob,
  fileName: string,
  detail: string,
): Promise<void> {
  try {
    await addDoc(
      institutionCollection(c.institutionId, "audit_log"),
      buildAuditEntry({
        institutionId: c.institutionId,
        eventType: "exam_paper_download",
        detail,
        targetUid: c.exam.id,
        targetName: c.exam.title ?? "",
        performedBy: c.actor.uid,
        performedByName: c.actor.name,
      }),
    );
  } catch (err) {
    throw new PaperDownloadNotRecordedError(err);
  }
  saveBlob(blob, fileName);
}

const names = (exam: ResultsExam) => ({
  title: exam.title ?? "",
  className: exam.className,
  subjectName: exam.subjectName,
});

/** One student's paper, from what the paper screen already holds: no reads, one audit write. */
export async function downloadStudentPaper(
  c: PaperDownloadContext,
  p: {
    questions: readonly ExamQuestion[];
    key: ExamKeyAnswers;
    packs: PackMap;
    student: PaperPdfStudent;
  },
): Promise<void> {
  const view = paperPdfView({
    exam: c.exam,
    questions: p.questions,
    key: p.key,
    student: p.student,
  });
  const blob = await renderPdf(c, {
    views: [view],
    questions: p.questions,
    packs: p.packs,
  });
  await recordThenSave(
    c,
    blob,
    paperPdfFileName(c.exam.title, p.student.name),
    examPaperDownloadDetail({
      ...names(c.exam),
      studentName: p.student.name,
      papers: 1,
    }),
  );
}

/**
 * An exam's picture packs as one React Query entry, shared by the paper screen and the class PDF, so opening papers and
 * downloading the class (or downloading twice) reads the packs once while the entry is fresh. A picture-heavy exam's
 * packs can come to tens of megabytes, which counts against Firestore's free monthly download allowance.
 */
export function paperPacksQuery(
  institutionId: string,
  exam: { id: string; imagePacks?: number },
) {
  return {
    queryKey: ["examPaperPacks", institutionId, exam.id] as const,
    queryFn: (): Promise<PackMap> =>
      (exam.imagePacks ?? 0) > 0
        ? loadExamPacks(institutionId, exam.id)
        : Promise.resolve({}),
    staleTime: LIST_STALE_MS,
  };
}

/**
 * Every paper of the class in one PDF, the cover page first. Reads the papers (one read each); the picture packs come
 * from `loadPacks` (the shared cache) and the grades from the results screen. Returns how many papers it held; 0 means
 * no file (nothing to download).
 */
export async function downloadClassPapers(
  c: PaperDownloadContext,
  p: {
    questions: readonly ExamQuestion[];
    key: ExamKeyAnswers;
    grades: readonly GradeForRow[];
    maxScore: number;
    loadPacks: () => Promise<PackMap>;
  },
): Promise<number> {
  const [snap, packs] = await Promise.all([
    getDocs(
      institutionSubcollection(c.institutionId, "exams", c.exam.id, "papers"),
    ),
    p.loadPacks(),
  ]);
  const papers = snap.docs.map((d) => d.data() as ExamPaperDocument);
  if (papers.length === 0) return 0;
  const students = classPdfStudents(papers, p.grades);
  const views = students.map((s) =>
    paperPdfView({
      exam: c.exam,
      questions: p.questions,
      key: p.key,
      student: {
        name: s.name,
        grade: s.grade,
        paper: s.paper,
        attempt: null,
        activity: s.grade?.integrity ?? null,
      },
    }),
  );
  const cover = coverFigures({
    questions: p.questions,
    key: p.key,
    grades: p.grades,
    papers,
    maxScore: p.maxScore,
    finalizedStats:
      c.exam.status === "finalized" ? c.exam.questionStats : undefined,
  });
  const blob = await renderPdf(c, {
    views,
    questions: p.questions,
    packs,
    cover,
  });
  await recordThenSave(
    c,
    blob,
    paperPdfFileName(c.exam.title),
    examPaperDownloadDetail({ ...names(c.exam), papers: papers.length }),
  );
  return papers.length;
}
