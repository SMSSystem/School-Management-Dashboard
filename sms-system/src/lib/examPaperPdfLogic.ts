import {
  classStats,
  difficultyPercent,
  questionStatsFrom,
  type ClassStats,
} from "./examStats";
import type { GradeForRow } from "./examResultsRows";
import { naturalCompare } from "./sortByName";
import type {
  ExamKeyAnswers,
  ExamPaperDocument,
  ExamQuestion,
  ExamQuestionImage,
  ExamQuestionStat,
} from "@/types/exams";

// The pure part of the paper PDFs (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.2): the file names, the class
// PDF's order and its cover figures, and which pictures a PDF needs. Firebase-free and DOM-free, so it is tested directly.

/**
 * The font families of the paper PDFs, registered by examPaperPdfFont.ts before a PDF is made: Noto Sans for the text and
 * Noto Sans Math for the symbols it lacks, so maths and science questions print (the built-in Helvetica has Western
 * European letters only). PAPER_FONT_STACK is what the PDF's styles use.
 */
export const PAPER_FONT_FAMILY = "PaperSans";
export const PAPER_MATH_FONT_FAMILY = "PaperMath";
export const PAPER_FONT_STACK = [PAPER_FONT_FAMILY, PAPER_MATH_FONT_FAMILY];

/** A file name with the characters Windows and macOS refuse taken out, and at most 120 characters. */
function safeName(text: string, fallback: string): string {
  // Control characters (below a space), which no file system wants in a name, become spaces.
  const base = Array.from(text, (ch) => (ch < " " ? " " : ch))
    .join("")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120)
    .trim();
  return base || fallback;
}

/** `<exam title> - <student name>.pdf` for one student, `<exam title> - all papers.pdf` for the class. */
export function paperPdfFileName(
  examTitle: string | undefined,
  studentName?: string,
): string {
  const title = safeName(examTitle ?? "", "Exam");
  return `${title} - ${studentName === undefined ? "all papers" : safeName(studentName, "Student")}.pdf`;
}

/** One student of the class PDF: the paper, and the grade when there is one. */
export type ClassPdfStudent = {
  studentId: string;
  name: string;
  paper: ExamPaperDocument;
  grade: GradeForRow | null;
};

/** The papers in student-name order (D9), each with its grade. A paper's own name wins over the grade's. */
export function classPdfStudents(
  papers: readonly ExamPaperDocument[],
  grades: readonly GradeForRow[],
): ClassPdfStudent[] {
  const byStudent = new Map(grades.map((g) => [g.studentId, g]));
  return papers
    .map((paper) => {
      const grade = byStudent.get(paper.studentId) ?? null;
      return {
        studentId: paper.studentId,
        name: paper.studentName || grade?.studentName || "Student",
        paper,
        grade,
      };
    })
    .sort(
      (a, b) =>
        naturalCompare(a.name, b.name) ||
        a.studentId.localeCompare(b.studentId),
    );
}

/** Why Download all papers (PDF) is off, or null when it is on: an exam finalized before papers were kept has none. */
export function papersPdfDisabledReason(exam: {
  status?: string;
  papersKept?: boolean;
}): string | null {
  return exam.status === "finalized" && exam.papersKept !== true
    ? "This exam was finalized before papers were kept, so there are none to download."
    : null;
}

/** A row of the cover page's difficulty table. */
export type CoverQuestionRow = {
  number: number;
  text: string;
  answered: number;
  correct: number;
  percent: number | null;
};

export type CoverFigures = {
  /** Over every graded student of the exam, as on the results screen (a student without a paper included). */
  stats: ClassStats;
  maxScore: number;
  papers: number;
  questions: CoverQuestionRow[];
  /** Where the difficulty figures come from, for the line under the table. */
  source: string;
};

const SNIPPET = 120;

/**
 * The cover page's figures. After Finalize the difficulty comes from the counts Finalize kept (the same as the results
 * screen); before it, it is counted from the papers' answers, which hold what each student handed in.
 */
export function coverFigures(p: {
  questions: readonly ExamQuestion[];
  key: ExamKeyAnswers;
  grades: readonly GradeForRow[];
  papers: readonly Pick<ExamPaperDocument, "answers">[];
  maxScore: number;
  finalizedStats?: Readonly<Record<string, ExamQuestionStat>>;
}): CoverFigures {
  const stats =
    p.finalizedStats ?? questionStatsFrom(p.papers, p.questions, p.key);
  return {
    stats: classStats(p.grades.map((g) => g.score)),
    maxScore: p.maxScore,
    papers: p.papers.length,
    questions: p.questions.map((q, i) => {
      const s = stats[q.id];
      const text = q.text.trim();
      return {
        number: i + 1,
        text: text.length > SNIPPET ? `${text.slice(0, SNIPPET - 1)}…` : text,
        answered: s?.answered ?? 0,
        correct: s?.correct ?? 0,
        percent: difficultyPercent(s),
      };
    }),
    source: p.finalizedStats
      ? "Counted when the exam was finalized."
      : "Counted from the papers in this file. Partial credit does not count as right.",
  };
}

/** The key a picture has in the PDF's picture map. */
export const pdfImageKey = (
  image: Pick<ExamQuestionImage, "pack" | "id">,
): string => `${image.pack}:${image.id}`;

/** The pictures the questions show, each once. A decorative picture is left out, as the paper screen hides it. */
export function pdfImageRefs(
  questions: readonly Pick<ExamQuestion, "image">[],
): { key: string; pack: number; id: string }[] {
  const seen = new Map<string, { key: string; pack: number; id: string }>();
  for (const q of questions) {
    if (!q.image || q.image.decorative) continue;
    const key = pdfImageKey(q.image);
    if (!seen.has(key))
      seen.set(key, { key, pack: q.image.pack, id: q.image.id });
  }
  return [...seen.values()];
}

/** The PDF engine draws PNG and JPEG only; any other picture is redrawn as PNG first. */
export const pdfNeedsConversion = (mime: string): boolean =>
  mime !== "image/png" && mime !== "image/jpeg";
