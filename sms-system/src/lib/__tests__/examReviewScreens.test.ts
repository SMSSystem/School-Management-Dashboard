import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { flat } from "./sourceText";
import ExamFinishedScreen from "../../components/exam/take/ExamFinishedScreen";
import ExamReviewLink from "../../components/exam/ExamReviewLink";
import ReviewQuestion from "../../components/exam/review/ReviewQuestion";
import { turnOnReviewMenu } from "../../components/exam/results/turnOnReviewMenu";
import { reviewQuestions } from "../examReview";
import { scoreView } from "../examStudentLogic";
import {
  listPairs,
  statusKey,
  studentListRows,
  type ExamListDoc,
  type StatusMaps,
} from "../examStudentRows";
import pageRaw from "../../scenes/(dashboard)/list/exams/review/index.tsx?raw";
import hookRaw from "../../hooks/useExamReview.ts?raw";
import routesRaw from "../../routes/academicRoutes.tsx?raw";
import type { ExamQuestion } from "@/types/exams";

// The student's review of their own paper (EXAM_PAPER_REVIEW_SPEC.md §8.4): the entries on the finished screen and the
// Exams list, the question view, and pins on the page, the hook and the route. The reads themselves are checked against
// the rules in rules-tests/examReview.rules.test.ts.

const inRouter = (el: ReactElement) =>
  renderToStaticMarkup(createElement(MemoryRouter, null, el));
const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 8, 15, 0, 0);
const ts = (ms: number) => ({ toMillis: () => ms });

describe("ExamFinishedScreen review entry", () => {
  const finished = (
    review: Parameters<typeof ExamFinishedScreen>[0]["review"],
  ) =>
    inRouter(
      createElement(ExamFinishedScreen, {
        kind: "submitted",
        title: "Unit 3 Quiz",
        subtitle: "Maths",
        score: scoreView({ score: 8, maxScore: 10 }),
        examId: "e1",
        review,
      }),
    );

  it("links to the review once it is open", () => {
    expect(finished({ open: true })).toMatch(
      /href="\/dashboard\/list\/exams\/e1\/review"[^>]*>Review your paper</,
    );
  });

  it("says when the review opens before that", () => {
    const html = finished({ open: false, opensAtMs: NOW + HOUR });
    expect(html).toContain("You can review your paper from ");
    expect(html).not.toContain("/review");
  });

  it("offers nothing when review is off", () => {
    expect(finished(null)).not.toContain("review your paper");
  });
});

describe("the Exams list Review entry", () => {
  const exam = (over: Partial<ExamListDoc> = {}): ExamListDoc => ({
    id: "e1",
    classId: "c1",
    subjectName: "Maths",
    title: "Unit 3 Quiz",
    date: "2026-12-08",
    duration: 45,
    online: true,
    status: "closed",
    opensAt: ts(NOW - 6 * HOUR),
    closesAt: ts(NOW - 3 * HOUR),
    review: true,
    ...over,
  });
  const maps = (releaseAtMs: number | null): StatusMaps => ({
    attempts: new Map([[statusKey("e1", "stu1"), { status: "submitted" }]]),
    grades: new Map([
      [statusKey("e1", "stu1"), { score: 8, maxScore: 10, releaseAtMs }],
    ]),
  });
  const membership = { classId: "c1", subjectIds: [] } as never;
  const rowFor = (
    e: ExamListDoc,
    m: StatusMaps,
    role: "student" | "parent" = "student",
  ) => {
    const pairs =
      role === "student"
        ? listPairs([e], { role, uid: "stu1", membership })
        : listPairs([e], {
            role,
            children: [{ uid: "stu1", name: "Ann", classId: "c1" } as never],
          });
    return studentListRows(pairs, role, m, NOW)[0];
  };

  it("is open after the release and the close plus 120 minutes", () => {
    expect(rowFor(exam(), maps(NOW - HOUR))?.review).toEqual({ open: true });
  });

  it("gives the opening time while the close plus 120 minutes has not passed", () => {
    const row = rowFor(exam({ closesAt: ts(NOW - HOUR) }), maps(NOW - HOUR));
    expect(row?.review).toEqual({ open: false, opensAtMs: NOW + HOUR });
  });

  it("is none with review off, and never for a parent (R2)", () => {
    expect(
      rowFor(exam({ review: undefined }), maps(NOW - HOUR))?.review,
    ).toBeNull();
    expect(
      rowFor(exam(), maps(NOW - HOUR), "parent")?.review ?? null,
    ).toBeNull();
  });

  it("renders a Review link, or the time, or nothing", () => {
    expect(
      inRouter(
        createElement(ExamReviewLink, {
          examId: "e1",
          title: "Quiz",
          review: { open: true },
        }),
      ),
    ).toMatch(/href="\/dashboard\/list\/exams\/e1\/review"[^>]*>Review</);
    expect(
      inRouter(
        createElement(ExamReviewLink, {
          examId: "e1",
          title: "Quiz",
          review: { open: false, opensAtMs: NOW },
        }),
      ),
    ).toContain("Review from ");
    expect(
      inRouter(
        createElement(ExamReviewLink, {
          examId: "e1",
          title: "Quiz",
          review: null,
        }),
      ),
    ).toBe("");
  });
});

describe("ReviewQuestion", () => {
  const q: ExamQuestion = {
    id: "q1",
    text: "2 + 2?",
    type: "single",
    points: 2,
    options: [
      { id: "a", text: "3" },
      { id: "b", text: "4" },
    ],
  } as unknown as ExamQuestion;

  it("marks the student's choice and the result word, never the correct option or the points (R5)", () => {
    const [view] = reviewQuestions([q], {
      answers: { q1: ["a"] },
      results: { q1: "incorrect" },
    });
    const html = renderToStaticMarkup(
      createElement(ReviewQuestion, {
        view,
        image: undefined,
        pictureSrc: undefined,
      }),
    );
    expect(html).toContain("Your answer");
    expect(html).toContain("Incorrect");
    expect(html).not.toContain("Correct answer");
    expect(html).not.toContain("Points");
  });
});

describe("the review page, hook and route", () => {
  const page = flat(pageRaw);
  const hook = flat(hookRaw);
  const routes = flat(routesRaw);

  it("is a student-only route", () => {
    expect(routes).toContain(
      flat(
        `path="/dashboard/list/exams/:examId/review" element={ role === "student" ? ( <ExamReviewPage />`,
      ),
    );
  });

  it("never shows the key or the points", () => {
    expect(page).not.toContain("Correct answer");
    expect(page).not.toContain("Points");
    expect(page).not.toContain(".points");
    expect(hook).not.toContain("private");
    expect(hook).not.toContain("loadExamContent");
  });

  it("reads the paper, questions and packs only once the review is open", () => {
    const open = hook.indexOf(flat('if (!entry.open) return { state: "later"'));
    expect(open).toBeGreaterThan(-1);
    expect(hook.indexOf(flat('"papers", uid'))).toBeGreaterThan(open);
    expect(
      hook.indexOf(flat("loadExamQuestions(institutionId, examId)")),
    ).toBeGreaterThan(open);
    expect(hook).toContain(flat("isImageDataUrl(img.data)"));
  });
});

describe("turnOnReviewMenu", () => {
  const noop = () => undefined;
  it("adds Turn on review to the phone's More menu only when shown, disabled with the reason when there is one", () => {
    expect(
      turnOnReviewMenu({ shown: false, disabledReason: null }, false, noop),
    ).toEqual([]);
    expect(
      turnOnReviewMenu({ shown: true, disabledReason: null }, false, noop)[0],
    ).toMatchObject({ label: "Turn on review", disabled: false });
    expect(
      turnOnReviewMenu(
        { shown: true, disabledReason: "No papers." },
        false,
        noop,
      )[0],
    ).toMatchObject({ disabled: true, title: "No papers." });
  });
});

describe("the review page while it is not open yet", () => {
  const page = flat(pageRaw);
  const hook = flat(hookRaw);

  it("reads again when the review opens, and says 'in a moment' when the server's clock is behind", () => {
    expect(hook).toContain(
      flat("const delay = reviewRefetchDelay(data, Date.now());"),
    );
    expect(hook).toContain(
      flat("const timer = setTimeout(() => void refetch(), delay);"),
    );
    expect(hook).toContain(flat("return () => clearTimeout(timer);"));
    expect(hook).toContain(flat("soon: true"));
    expect(page).toContain(
      flat('"Your paper will be ready to review in a moment."'),
    );
  });
});
