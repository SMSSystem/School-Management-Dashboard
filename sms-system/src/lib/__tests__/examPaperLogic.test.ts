import { describe, expect, it } from "vitest";
import { paperLinks } from "../examPaperLinks";
import {
  paperCounts,
  paperFields,
  paperMethodText,
  paperNotice,
  paperQuestionView,
  paperSummaryText,
  planPapers,
  questionOutcome,
  submitReasonText,
} from "../examPaperLogic";
import type { ExamQuestion, ExamQuestionResult } from "@/types/exams";

// A student's paper (EXAM_PAPER_REVIEW_SPEC.md §4.1, §5 and R5–R7, R22–R25).

const opts = (...ids: string[]) =>
  ids.map((id) => ({ id, text: `Option ${id}` }));
const single = (id: string, points = 1): ExamQuestion => ({
  id,
  text: `Question ${id}`,
  kind: "single",
  options: opts("a", "b", "c", "d"),
  points,
});
const multiple = (id: string, points = 2): ExamQuestion => ({
  id,
  text: `Question ${id}`,
  kind: "multiple",
  options: opts("a", "b", "c", "d"),
  points,
});

describe("questionOutcome", () => {
  it("is correct for exactly the key and incorrect otherwise", () => {
    expect(
      questionOutcome(single("q"), ["b"], ["b"], "all_or_nothing"),
    ).toEqual({ result: "correct", earned: 1 });
    expect(
      questionOutcome(single("q"), ["a"], ["b"], "all_or_nothing"),
    ).toEqual({ result: "incorrect", earned: 0 });
  });

  it("calls a partly right multiple-answer question incorrect, keeping its partial points", () => {
    expect(
      questionOutcome(multiple("q", 2), ["a"], ["a", "b"], "partial"),
    ).toEqual({ result: "incorrect", earned: 1 });
    expect(
      questionOutcome(multiple("q", 2), ["a"], ["a", "b"], "all_or_nothing"),
    ).toEqual({ result: "incorrect", earned: 0 });
  });

  it("is not answered when blank, with or without a key answer", () => {
    expect(questionOutcome(single("q"), [], ["b"], "partial").result).toBe(
      "unanswered",
    );
    expect(
      questionOutcome(single("q"), undefined, undefined, "partial").result,
    ).toBe("unanswered");
    expect(questionOutcome(single("q"), [], [], "partial").result).toBe(
      "unanswered",
    );
  });

  it("is not marked when answered but the question has no usable key answer", () => {
    expect(questionOutcome(single("q"), ["a"], undefined, "partial")).toEqual({
      result: "unmarked",
      earned: 0,
    });
    expect(questionOutcome(single("q"), ["a"], ["zz"], "partial").result).toBe(
      "unmarked",
    );
  });

  it("ignores option ids that are not in the question", () => {
    expect(questionOutcome(single("q"), ["zz"], ["b"], "partial").result).toBe(
      "unanswered",
    );
    expect(
      questionOutcome(single("q"), ["b", "zz"], ["b"], "partial").result,
    ).toBe("correct");
  });
});

describe("paperFields", () => {
  const questions = [single("q1"), multiple("q2"), single("q3"), single("q4")];
  const fields = paperFields({
    institutionId: "inst",
    student: { studentId: "s1", studentName: "Ann", classId: "c1" },
    answers: { q1: ["b"], q2: ["a"], q4: ["c"], gone: ["a"] },
    questions,
    key: { q1: ["b"], q2: ["a", "b"], q3: ["a"] },
    scoringMode: "partial",
    keyRevision: 3,
    writerUid: "teacher",
    serverTime: "NOW",
  });

  it("has one result per question and copies only the exam questions’ answers", () => {
    expect(fields.results).toEqual({
      q1: "correct",
      q2: "incorrect",
      q3: "unanswered",
      q4: "unmarked",
    });
    expect(fields.answers).toEqual({ q1: ["b"], q2: ["a"], q4: ["c"] });
  });

  it("marks part marks and records who wrote it, with which key", () => {
    expect(fields).toMatchObject({
      partialMarks: true,
      keyRevision: 3,
      writtenBy: "teacher",
      writtenAt: "NOW",
      studentId: "s1",
      classId: "c1",
    });
    expect(Object.keys(fields).sort()).toEqual(
      [
        "answers",
        "classId",
        "institutionId",
        "keyRevision",
        "partialMarks",
        "results",
        "studentId",
        "studentName",
        "writtenAt",
        "writtenBy",
      ].sort(),
    );
  });

  it("has no part marks under all-or-nothing, and defaults to it", () => {
    const plain = paperFields({
      institutionId: "inst",
      student: { studentId: "s1", studentName: "Ann", classId: "c1" },
      answers: { q2: ["a"] },
      questions,
      key: { q2: ["a", "b"] },
      scoringMode: undefined,
      keyRevision: 1,
      writerUid: "t",
      serverTime: "NOW",
    });
    expect(plain.partialMarks).toBe(false);
  });

  it("keeps only the question's own option ids, once each, so junk a student wrote is not kept", () => {
    const junk = "x".repeat(10_000);
    const kept = paperFields({
      institutionId: "inst",
      student: { studentId: "s1", studentName: "Ann", classId: "c1" },
      answers: { q1: [junk], q2: ["a", "a", junk, "b"] },
      questions,
      key: { q1: ["b"], q2: ["a", "b"] },
      scoringMode: "partial",
      keyRevision: 1,
      writerUid: "t",
      serverTime: "NOW",
    });
    expect(kept.answers).toEqual({ q2: ["a", "b"] });
    expect(kept.results).toMatchObject({ q1: "unanswered", q2: "correct" });
  });
});

describe("the summary line", () => {
  it("counts each result and leaves out zeros", () => {
    const results: Record<string, ExamQuestionResult> = {
      a: "correct",
      b: "correct",
      c: "incorrect",
      d: "unmarked",
    };
    const qs = ["a", "b", "c", "d", "e"].map((id) => single(id));
    const counts = paperCounts(results, qs);
    expect(counts).toEqual({
      correct: 2,
      incorrect: 1,
      unanswered: 0,
      unmarked: 1,
    });
    expect(paperSummaryText(counts)).toBe(
      "2 correct, 1 incorrect, 1 not marked",
    );
  });
});

describe("paperQuestionView", () => {
  it("marks the chosen and the correct options, with the points earned", () => {
    const view = paperQuestionView({
      question: multiple("q", 2),
      chosen: ["a", "c"],
      correctIds: ["a", "b"],
      scoringMode: "partial",
      storedResult: "incorrect",
    });
    expect(view.options.filter((o) => o.chosen).map((o) => o.id)).toEqual([
      "a",
      "c",
    ]);
    expect(view.options.filter((o) => o.correct).map((o) => o.id)).toEqual([
      "a",
      "b",
    ]);
    expect(view).toMatchObject({ result: "incorrect", earned: 0, points: 2 });
  });

  it("has no result before the student is graded", () => {
    expect(
      paperQuestionView({
        question: single("q"),
        chosen: ["b"],
        correctIds: ["b"],
        scoringMode: undefined,
      }).result,
    ).toBeNull();
  });
});

describe("planPapers", () => {
  const now = 1_000_000_000;
  const attempts = [
    { studentId: "done", status: "submitted" as const, deadlineAtMs: now },
    { studentId: "stale", status: "submitted" as const, deadlineAtMs: now },
    { studentId: "current", status: "submitted" as const, deadlineAtMs: now },
    {
      studentId: "sitting",
      status: "in_progress" as const,
      deadlineAtMs: now + 60_000,
    },
    {
      studentId: "lapsed",
      status: "in_progress" as const,
      deadlineAtMs: now - 120_000,
    },
  ];

  it("writes a paper for each finished attempt whose paper is missing or on an older key", () => {
    const papers = new Map([
      ["stale", 1],
      ["current", 2],
    ]);
    expect(
      planPapers({ attempts, papers, keyRevision: 2, nowMs: now }),
    ).toEqual(["done", "stale", "lapsed"]);
  });

  it("writes nothing when every paper is current", () => {
    const papers = new Map(attempts.map((a) => [a.studentId, 2]));
    expect(
      planPapers({ attempts, papers, keyRevision: 2, nowMs: now }),
    ).toEqual([]);
  });
});

describe("the header and notices of the staff paper", () => {
  it("says how the score was made", () => {
    expect(paperMethodText(null)).toBe("Not graded yet");
    expect(paperMethodText({ method: "auto" })).toBe("Marked automatically");
    expect(paperMethodText({ method: "manual", gradedByName: "Ms Lee" })).toBe(
      "Entered by Ms Lee",
    );
    expect(
      paperMethodText({
        method: "manual",
        gradedByName: "Ms Lee",
        manualReason: "Re-marked Q4",
      }),
    ).toBe("Changed by Ms Lee: Re-marked Q4");
    expect(submitReasonText("timeout")).toBe("handed in when the time ran out");
    expect(submitReasonText(undefined)).toBe("");
  });

  const base = {
    examKeyRevision: 2,
    finalized: false,
    papersKept: false,
    hasGrade: true,
    attempt: null,
  };

  it("says nothing for a current paper and flags one on an older key", () => {
    expect(
      paperNotice({ ...base, hasPaper: true, paperKeyRevision: 2 }),
    ).toBeNull();
    expect(
      paperNotice({ ...base, hasPaper: true, paperKeyRevision: 1 })?.text,
    ).toContain("earlier answer key");
  });

  it("flags an automatic score still on an older key, but not a teacher's score", () => {
    expect(
      paperNotice({
        ...base,
        hasPaper: true,
        paperKeyRevision: 2,
        autoGradeKeyRevision: 1,
      })?.text,
    ).toContain("may not add up");
    expect(
      paperNotice({
        ...base,
        hasPaper: true,
        paperKeyRevision: 2,
        autoGradeKeyRevision: undefined,
      }),
    ).toBeNull();
  });

  it("explains a missing paper", () => {
    expect(
      paperNotice({ ...base, hasPaper: false, finalized: true }),
    ).toMatchObject({
      showQuestions: false,
      text: expect.stringContaining("were not kept"),
    });
    expect(
      paperNotice({
        ...base,
        hasPaper: false,
        attempt: { status: "submitted" },
      }),
    ).toMatchObject({ text: "Not graded yet.", showAnswers: true });
    expect(paperNotice({ ...base, hasPaper: false })).toMatchObject({
      showQuestions: true,
      showAnswers: false,
      text: expect.stringContaining("did not sit"),
    });
    expect(
      paperNotice({ ...base, hasPaper: false, hasGrade: false })?.showQuestions,
    ).toBe(false);
  });
});

describe("the View paper links of the results table", () => {
  const rows = [
    { studentId: "a", name: "Ann", status: "Graded" as const },
    { studentId: "b", name: "Ben", status: "Not started" as const },
    { studentId: "c", name: "Cy", status: "In progress" as const },
  ];

  it("links every student who started, in the table order", () => {
    const { paperHref, paperOrder } = paperLinks(
      { id: "e1", status: "closed" },
      rows,
    );
    expect(paperHref(rows[0])).toBe("/dashboard/list/exams/e1/results/a");
    expect(paperHref(rows[1])).toBeNull();
    expect(paperOrder).toEqual([
      { id: "a", name: "Ann" },
      { id: "c", name: "Cy" },
    ]);
  });

  it("links nothing on an exam finalized before papers were kept", () => {
    expect(
      paperLinks({ id: "e1", status: "finalized" }, rows).paperOrder,
    ).toEqual([]);
    expect(
      paperLinks({ id: "e1", status: "finalized", papersKept: true }, rows)
        .paperOrder,
    ).toHaveLength(2);
  });
});
