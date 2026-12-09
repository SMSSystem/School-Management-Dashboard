import { describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import {
  classPdfStudents,
  coverFigures,
  paperPdfFileName,
  papersPdfDisabledReason,
  pdfImageKey,
  pdfImageRefs,
  pdfNeedsConversion,
} from "../examPaperPdfLogic";
import {
  examPdfSubtitle,
  paperPdfView,
  type PaperPdfStudent,
} from "../examPaperPdfView";
import { examPaperDownloadDetail } from "../teacherAudit";
import type { GradeForRow } from "../examResultsRows";
import type {
  ExamPaperDocument,
  ExamQuestion,
  ExamQuestionImage,
} from "@/types/exams";
import downloadRaw from "../examPaperDownload.ts?raw";
import paperHookRaw from "../../hooks/useExamPaper.ts?raw";
import resultsHookRaw from "../../hooks/useExamResults.ts?raw";
import pdfDocRaw from "../../components/exam/paper/ExamPaperPDF.tsx?raw";
import paperPageRaw from "../../scenes/(dashboard)/list/exams/results/paper/index.tsx?raw";
import { flat } from "./sourceText";

// The paper PDFs (EXAM_PAPER_REVIEW_SPEC.md §8.2, R18, R19, R27): the file names, the class order, the cover figures, the
// pictures, the words of a student's part, the audit detail, and the order "record, then save".

const image = (
  id: string,
  pack = 0,
  decorative = false,
): ExamQuestionImage => ({
  id,
  pack,
  w: 10,
  h: 10,
  bytes: 100,
  exact: true,
  alt: decorative ? "" : `Alt ${id}`,
  ...(decorative ? { decorative } : {}),
});
const q = (id: string, extra: Partial<ExamQuestion> = {}): ExamQuestion => ({
  id,
  text: `Question ${id}`,
  kind: "single",
  options: [
    { id: "a", text: "Option a" },
    { id: "b", text: "Option b" },
  ],
  points: 2,
  ...extra,
});
const grade = (
  studentId: string,
  studentName: string,
  score: number,
  extra: Partial<GradeForRow> = {},
): GradeForRow => ({
  studentId,
  studentName,
  score,
  maxScore: 4,
  method: "auto",
  gradedByName: "Ms Teacher",
  keyRevision: 1,
  releaseAtMs: null,
  resultSynced: false,
  ...extra,
});
const paper = (
  studentId: string,
  studentName: string,
  answers: Record<string, string[]>,
  results: ExamPaperDocument["results"],
): ExamPaperDocument =>
  ({
    institutionId: "i",
    studentId,
    studentName,
    classId: "c",
    answers,
    results,
    partialMarks: false,
    keyRevision: 1,
    writtenBy: "t",
    writtenAt: null,
  }) as unknown as ExamPaperDocument;

describe("paperPdfFileName", () => {
  it("names one student and the class", () => {
    expect(paperPdfFileName("Term 1 Quiz", "Ann Lee")).toBe(
      "Term 1 Quiz - Ann Lee.pdf",
    );
    expect(paperPdfFileName("Term 1 Quiz")).toBe(
      "Term 1 Quiz - all papers.pdf",
    );
  });

  it("takes out characters a file system refuses, and falls back when nothing is left", () => {
    expect(paperPdfFileName("Quiz: 1/2 <A>", 'O"Brien?')).toBe(
      "Quiz 1 2 A - O Brien.pdf",
    );
    expect(paperPdfFileName("", "")).toBe("Exam - Student.pdf");
    expect(paperPdfFileName(undefined)).toBe("Exam - all papers.pdf");
    expect(paperPdfFileName("x".repeat(300)).length).toBeLessThanOrEqual(
      120 + " - all papers.pdf".length,
    );
  });
});

describe("classPdfStudents", () => {
  it("puts the papers in student-name order (D9), each with its grade", () => {
    const out = classPdfStudents(
      [
        paper("s3", "Student 10", {}, {}),
        paper("s1", "Ann", {}, {}),
        paper("s2", "Student 2", {}, {}),
      ],
      [grade("s1", "Ann", 3), grade("s3", "Student 10", 1)],
    );
    expect(out.map((s) => s.name)).toEqual(["Ann", "Student 2", "Student 10"]);
    expect(out[0].grade?.score).toBe(3);
    expect(out[1].grade).toBeNull();
  });
});

describe("coverFigures", () => {
  const questions = [q("q1"), q("q2")];
  const key = { q1: ["a"], q2: ["b"] };
  const papers = [
    paper("s1", "A", { q1: ["a"], q2: ["a"] }, {}),
    paper("s2", "B", { q1: ["a"] }, {}),
  ];
  const grades = [
    grade("s1", "A", 2),
    grade("s2", "B", 2),
    grade("s3", "C", 4, { method: "manual" }),
  ];

  it("works out the class figures from every grade and the difficulty from the papers before Finalize", () => {
    const c = coverFigures({ questions, key, grades, papers, maxScore: 4 });
    expect(c.stats).toEqual({ count: 3, average: 2.67, min: 2, max: 4 });
    expect(c.papers).toBe(2);
    expect(c.questions[0]).toMatchObject({
      number: 1,
      answered: 2,
      correct: 2,
      percent: 100,
    });
    expect(c.questions[1]).toMatchObject({
      number: 2,
      answered: 1,
      correct: 0,
      percent: 0,
    });
    expect(c.source).toContain("from the papers");
  });

  it("uses the counts Finalize kept after Finalize", () => {
    const c = coverFigures({
      questions,
      key,
      grades,
      papers,
      maxScore: 4,
      finalizedStats: { q1: { answered: 10, correct: 5 } },
    });
    expect(c.questions[0]).toMatchObject({
      answered: 10,
      correct: 5,
      percent: 50,
    });
    expect(c.questions[1]).toMatchObject({ answered: 0, percent: null });
    expect(c.source).toContain("finalized");
  });
});

describe("papersPdfDisabledReason", () => {
  it("turns the class PDF off only for an exam finalized before papers were kept", () => {
    expect(papersPdfDisabledReason({ status: "finalized" })).toContain(
      "finalized before papers were kept",
    );
    expect(
      papersPdfDisabledReason({ status: "finalized", papersKept: true }),
    ).toBeNull();
    expect(papersPdfDisabledReason({ status: "closed" })).toBeNull();
  });
});

describe("the pictures", () => {
  it("lists each picture once and leaves a decorative one out, as the paper screen hides it", () => {
    const refs = pdfImageRefs([
      q("q1", { image: image("p1") }),
      q("q2", { image: image("p1") }),
      q("q3", { image: image("p2", 1, true) }),
      q("q4"),
    ]);
    expect(refs).toEqual([{ key: "0:p1", pack: 0, id: "p1" }]);
    expect(pdfImageKey({ pack: 2, id: "x" })).toBe("2:x");
  });

  it("redraws anything but PNG and JPEG", () => {
    expect(pdfNeedsConversion("image/png")).toBe(false);
    expect(pdfNeedsConversion("image/jpeg")).toBe(false);
    expect(pdfNeedsConversion("image/webp")).toBe(true);
  });
});

describe("paperPdfView", () => {
  const exam = {
    keyRevision: 1,
    status: "closed" as const,
    papersKept: undefined,
    scoringMode: "all_or_nothing" as const,
  };
  const questions = [q("q1", { image: image("p1") }), q("q2")];
  const key = { q1: ["a"], q2: ["b"] };
  const student = (over: Partial<PaperPdfStudent>): PaperPdfStudent => ({
    name: "Ann Lee",
    grade: null,
    paper: null,
    attempt: null,
    activity: null,
    ...over,
  });

  it("marks the options in words and gives the result and points, as the paper screen does", () => {
    const v = paperPdfView({
      exam,
      questions,
      key,
      student: student({
        grade: grade("s1", "Ann Lee", 2),
        paper: paper(
          "s1",
          "Ann Lee",
          { q1: ["a"], q2: ["a"] },
          { q1: "correct", q2: "incorrect" },
        ),
      }),
    });
    expect(v.scoreLine).toBe("Score: 2 / 4 (50%) · Marked automatically");
    expect(v.summary).toBe("1 correct, 1 incorrect");
    expect(v.notice).toBeNull();
    expect(v.questions[0]).toMatchObject({
      number: 1,
      imageKey: "0:p1",
      alt: "Alt p1",
      result: "Correct",
      points: "Points: 2 / 2",
    });
    expect(v.questions[0].options.map((o) => o.marks)).toEqual([
      "Chosen, Correct answer",
      "",
    ]);
    expect(v.questions[1].options.map((o) => o.marks)).toEqual([
      "Chosen",
      "Correct answer",
    ]);
    expect(v.questions[1]).toMatchObject({
      result: "Incorrect",
      points: "Points: 0 / 2",
    });
  });

  it('says "Not graded yet" before grading, and shows the answers with no result', () => {
    const attempt = {
      studentId: "s1",
      studentName: "Ann Lee",
      classId: "c",
      status: "submitted" as const,
      deadlineAtMs: 0,
      answers: { q1: ["b"] },
      tabSwitches: 0,
      extraMinutes: 0,
      submitReason: "student" as const,
    };
    const v = paperPdfView({
      exam,
      questions,
      key,
      student: student({ attempt }),
    });
    expect(v.scoreLine).toContain("Not graded yet");
    expect(v.notice).toBe("Not graded yet.");
    expect(v.submittedLine).toBe("Submitted, handed in by the student");
    expect(v.questions[0]).toMatchObject({
      result: null,
      points: "Points: — / 2",
    });
    expect(v.questions[0].options[1].marks).toBe("Chosen");
  });

  it("shows the questions without answers for a score entered by hand (R10)", () => {
    const v = paperPdfView({
      exam,
      questions,
      key,
      student: student({
        grade: grade("s1", "Ann Lee", 3, { method: "manual" }),
      }),
    });
    expect(v.notice).toContain("did not sit the exam online");
    expect(v.questions).toHaveLength(2);
    expect(
      v.questions[0].options.every((o) => !o.marks.includes("Chosen")),
    ).toBe(true);
  });

  it("prints no questions when the exam was finalized before papers were kept", () => {
    const v = paperPdfView({
      exam: { ...exam, status: "finalized" },
      questions,
      key,
      student: student({ grade: grade("s1", "Ann Lee", 3) }),
    });
    expect(v.notice).toContain("were not kept");
    expect(v.questions).toEqual([]);
  });

  it("carries the activity figures and the timeline", () => {
    const v = paperPdfView({
      exam,
      questions,
      key,
      student: student({
        activity: {
          leaves: 2,
          hiddenLeaves: 0,
          awaySeconds: 90,
          longestAwaySeconds: 60,
          acts: 1,
          review: true,
          timeline: [],
        },
      }),
    });
    expect(v.activity).toMatchObject({
      review: true,
      lines: [],
      partial: false,
    });
    expect(v.activity?.figures).toContain("2 leaves");
    expect(v.activity?.figures).toContain("1 other thing recorded");
  });

  it("builds the line under the title from what is known", () => {
    expect(
      examPdfSubtitle({
        className: "3A",
        subjectName: "Maths",
        date: "2026-12-08",
      }),
    ).toBe("3A · Maths · 2026-12-08");
    expect(
      examPdfSubtitle({ className: "3A", subjectName: "", date: "" }),
    ).toBe("3A");
  });
});

describe("the audit entry of a download (R27)", () => {
  it("names one student, or counts the class, and never a score", () => {
    expect(
      examPaperDownloadDetail({
        title: "Quiz",
        className: "3A",
        subjectName: "Maths",
        studentName: "Ann Lee",
        papers: 1,
      }),
    ).toBe(
      "Downloaded the paper of Ann Lee of online exam Quiz for 3A, Maths as a PDF",
    );
    expect(
      examPaperDownloadDetail({ title: "Quiz", className: "3A", papers: 32 }),
    ).toBe(
      "Downloaded all papers (32 papers) of online exam Quiz for 3A as a PDF",
    );
    expect(
      examPaperDownloadDetail({ title: "x".repeat(400), papers: 2 }).length,
    ).toBe(300);
  });

  it("writes the entry before saving the file, and saves nothing when the entry fails", () => {
    const src = flat(downloadRaw);
    const record = src.slice(src.indexOf("async function recordThenSave"));
    const at = (s: string) => record.indexOf(flat(s));
    expect(at("eventType: 'exam_paper_download'")).toBeGreaterThan(0);
    expect(at("throw new PaperDownloadNotRecordedError(err)")).toBeGreaterThan(
      at("await addDoc("),
    );
    expect(at("throw new PaperDownloadNotRecordedError(err)")).toBeLessThan(
      at("saveBlob(blob, fileName)"),
    );
  });

  it("loads the PDF engine, the document and the picture step only when a download starts", () => {
    const src = flat(downloadRaw);
    for (const lazy of [
      "import('@react-pdf/renderer')",
      "import('@/components/exam/paper/ExamPaperPDF')",
      "import('./examPaperPdfImages')",
    ])
      expect(src).toContain(flat(lazy));
    expect(downloadRaw).not.toMatch(
      /^import [^\n]* from ['"]@react-pdf\/renderer['"]/m,
    );
  });

  it("offers Download PDF only to staff who manage the exam, never to a spectator", () => {
    expect(flat(paperHookRaw)).toContain(
      flat("canManageExam(data.exam, { uid: user.uid, role, departmentId })"),
    );
    expect(flat(paperPageRaw)).toContain(
      flat("if (!pdf.canDownload) return null;"),
    );
    expect(flat(resultsHookRaw)).toContain("downloadAllPapers");
  });
});

// The fonts the PDF registers (examPaperPdfFont.ts), as files on disk for the render tests.
const FONT_DIR = resolve(__dirname, "../../assets/fonts");
const FONT_FILES = [
  "NotoSans-Regular.ttf",
  "NotoSans-Bold.ttf",
  "NotoSansMath-Regular.ttf",
];
const SYMBOLS = "√π≤≥θ∑°±×÷∞≈≠µΩαβγΔ½²³→←€’“”…·•—ÑñéüЖж";
// A 1×1 PNG, the smallest real picture.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

async function renderPaper(
  questions: ExamQuestion[],
  images: ReadonlyMap<string, string>,
  name = "Ann Lee",
): Promise<string> {
  const [{ pdf, Font }, { default: ExamPaperPDF }, logic] = await Promise.all([
    import("@react-pdf/renderer"),
    import("@/components/exam/paper/ExamPaperPDF"),
    import("../examPaperPdfLogic"),
  ]);
  Font.register({
    family: logic.PAPER_FONT_FAMILY,
    fonts: [
      { src: resolve(FONT_DIR, FONT_FILES[0]) },
      { src: resolve(FONT_DIR, FONT_FILES[1]), fontWeight: "bold" },
    ],
  });
  Font.register({
    family: logic.PAPER_MATH_FONT_FAMILY,
    fonts: [{ src: resolve(FONT_DIR, FONT_FILES[2]) }],
  });
  const key = Object.fromEntries(questions.map((x) => [x.id, ["a"]]));
  const views = [
    paperPdfView({
      exam: { keyRevision: 1, status: "closed", scoringMode: "all_or_nothing" },
      questions,
      key,
      student: {
        name,
        grade: grade("s1", name, 2),
        paper: paper(
          "s1",
          name,
          { [questions[0].id]: ["a"] },
          { [questions[0].id]: "correct" },
        ),
        attempt: null,
        activity: null,
      },
    }),
  ];
  const cover = coverFigures({
    questions,
    key,
    grades: [grade("s1", name, 2)],
    papers: [],
    maxScore: 4,
  });
  const element = createElement(ExamPaperPDF, {
    exam: { title: "Quiz", subtitle: "3A · Maths", teacherName: "Ms T" },
    views,
    images,
    cover,
  }) as unknown as Parameters<typeof pdf>[0];
  const blob = await pdf(element).toBlob();
  // latin1 keeps every byte, so the PDF's own (uncompressed) dictionaries can be searched as text.
  return new TextDecoder("latin1").decode(await blob.arrayBuffer());
}

describe("ExamPaperPDF", () => {
  it("renders a class PDF with a cover page", async () => {
    const text = await renderPaper([q("q1"), q("q2")], new Map());
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(text.length).toBeGreaterThan(1000);
  }, 30_000);

  it("embeds Noto Sans and Noto Sans Math, so maths symbols and Greek letters print", async () => {
    const text = await renderPaper(
      [q("q1", { text: `Solve √x ≤ 2θ, ∑ π ≠ ∞ → ${SYMBOLS}` }), q("q2")],
      new Map(),
      "Ζωή Αλεξίου",
    );
    expect(text).toMatch(/\/BaseFont \/[A-Z]{6}\+NotoSans-Regular/);
    expect(text).toMatch(/\/BaseFont \/[A-Z]{6}\+NotoSans-Bold/);
    expect(text).toMatch(/\/BaseFont \/[A-Z]{6}\+NotoSansMath-Regular/);
    expect(text).not.toMatch(/\/BaseFont \/Helvetica/);
  }, 30_000);

  it("embeds a question's picture and still renders when another picture is missing", async () => {
    const shown = image("p1");
    const missing = image("p2");
    const text = await renderPaper(
      [q("q1", { image: shown }), q("q2", { image: missing })],
      new Map([[pdfImageKey(shown), PNG]]),
    );
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(text).toMatch(/\/Subtype \/Image/);
  }, 30_000);
});

describe("paper PDF fonts", () => {
  it("ships the fonts with their licences, and loads them only with the PDF", () => {
    for (const f of FONT_FILES) expect(existsSync(resolve(FONT_DIR, f)), f).toBe(true);
    for (const l of ["OFL-noto-sans.txt", "OFL-noto-sans-math.txt"]) {
      const licence = readFileSync(
        resolve(__dirname, "../../../public/licenses", l),
        "utf8",
      );
      expect(licence).toContain("SIL Open Font License, Version 1.1");
    }
    expect(flat(downloadRaw)).toContain(flat("import('./examPaperPdfFont')"));
    expect(flat(downloadRaw)).toContain("registerPaperFont(Font)");
    expect(flat(pdfDocRaw)).not.toContain("Helvetica");
    expect(flat(pdfDocRaw)).toContain("fontFamily: PAPER_FONT_STACK");
  });
});

describe("paper font registration", () => {
  it("registers once, and again after a failed PDF made it forget", async () => {
    const { registerPaperFont, forgetPaperFont } = await import(
      "../examPaperPdfFont"
    );
    const font = { register: vi.fn(), clear: vi.fn() };
    registerPaperFont(font);
    registerPaperFont(font);
    expect(font.register).toHaveBeenCalledTimes(2); // text and maths families, once
    forgetPaperFont(font);
    expect(font.clear).toHaveBeenCalledTimes(1);
    registerPaperFont(font);
    expect(font.register).toHaveBeenCalledTimes(4);
    forgetPaperFont(font); // leave the module as a fresh page would have it
  });

  it("forgets the fonts when making a PDF fails, so the next press fetches them again", () => {
    const src = flat(downloadRaw);
    expect(src).toContain(flat("return await pdf(document).toBlob();"));
    expect(src).toMatch(/catch \(err\) \{[^}]*forgetPaperFont\(Font\); throw err;/);
  });
});

describe("picture packs for the paper PDFs", () => {
  it("one cached entry serves the paper screen and the class PDF", () => {
    expect(flat(downloadRaw)).toContain(
      flat('queryKey: ["examPaperPacks", institutionId, exam.id] as const'),
    );
    expect(flat(paperHookRaw)).toContain(flat("...paperPacksQuery("));
    expect(flat(paperHookRaw)).not.toContain("loadExamPacks");
    // The paper screen starts the packs beside the questions, after the access check.
    expect(flat(paperHookRaw)).toContain(
      flat("void queryClient.prefetchQuery(paperPacksQuery(institutionId, exam));"),
    );
    expect(flat(resultsHookRaw)).toContain(
      flat("queryClient.fetchQuery(paperPacksQuery(ctx.institutionId, ctx.exam))"),
    );
    expect(flat(downloadRaw)).toContain(flat("p.loadPacks()"));
  });

  it("says the class PDF is being prepared while it is made", () => {
    expect(flat(resultsHookRaw)).toContain(
      flat('setNotice({ kind: "info", text: "Preparing the papers PDF…" });'),
    );
  });
});
