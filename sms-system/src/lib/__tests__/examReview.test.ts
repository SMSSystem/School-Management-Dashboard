import { describe, expect, it } from "vitest";
import {
  needsAnotherLook,
  reviewNotes,
  reviewOpen,
  reviewOpensAt,
  reviewQuestions,
  reviewRefetchDelay,
  REVIEW_SOON_RETRY_MS,
  turnOnReviewState,
} from "../examReview";
import { EXAM_LIMITS, type ExamQuestion } from "@/types/exams";

// A student's review of their own paper (EXAM_PAPER_REVIEW_SPEC.md §6, §8.4, R3, R5, R8–R10, R23, R26).

const MIN = 60_000;
const CLOSE = Date.UTC(2026, 11, 8, 15, 0, 0);
const AFTER = CLOSE + EXAM_LIMITS.maxExtraMinutes * MIN;

describe("reviewOpensAt", () => {
  it("opens at the later of the release and the close plus the longest extra time", () => {
    expect(
      reviewOpensAt({
        review: true,
        closesAtMs: CLOSE,
        releaseAtMs: CLOSE - 30 * MIN,
      }),
    ).toBe(AFTER);
    expect(
      reviewOpensAt({
        review: true,
        closesAtMs: CLOSE,
        releaseAtMs: AFTER + 5 * MIN,
      }),
    ).toBe(AFTER + 5 * MIN);
  });

  it("never opens with review off, with no close time, or with a score not released or scheduled", () => {
    expect(
      reviewOpensAt({ review: false, closesAtMs: CLOSE, releaseAtMs: CLOSE }),
    ).toBeNull();
    expect(
      reviewOpensAt({
        review: undefined,
        closesAtMs: CLOSE,
        releaseAtMs: CLOSE,
      }),
    ).toBeNull();
    expect(
      reviewOpensAt({
        review: true,
        closesAtMs: undefined,
        releaseAtMs: CLOSE,
      }),
    ).toBeNull();
    expect(
      reviewOpensAt({ review: true, closesAtMs: CLOSE, releaseAtMs: null }),
    ).toBeNull();
    expect(
      reviewOpensAt({
        review: true,
        closesAtMs: CLOSE,
        releaseAtMs: undefined,
      }),
    ).toBeNull();
  });

  it("is open from that moment exactly (the 120-minute edge)", () => {
    const p = { review: true, closesAtMs: CLOSE, releaseAtMs: CLOSE };
    expect(reviewOpen(p, AFTER - 1)).toBe(false);
    expect(reviewOpen(p, AFTER)).toBe(true);
    expect(reviewOpen({ ...p, review: false }, AFTER + MIN)).toBe(false);
  });
});

describe("reviewNotes", () => {
  const auto = { method: "auto" as const };
  const manual = { method: "manual" as const };
  it("says nothing for an automatic score with no part marks", () => {
    expect(
      reviewNotes({
        autoGrade: true,
        grade: auto,
        hasPaper: true,
        partialMarks: false,
      }),
    ).toEqual([]);
  });

  it("R23: a hand-marked exam, which wins over R26", () => {
    expect(
      reviewNotes({
        autoGrade: false,
        grade: manual,
        hasPaper: true,
        partialMarks: false,
      }),
    ).toEqual(["Your teacher marked this exam by hand."]);
  });

  it("R26: a first score marked by hand for a student who sat", () => {
    expect(
      reviewNotes({
        autoGrade: true,
        grade: manual,
        hasPaper: true,
        partialMarks: false,
      }),
    ).toEqual(["Your score was marked by your teacher."]);
  });

  it("R9: a changed score, beside the marking note; R8: part marks", () => {
    expect(
      reviewNotes({
        autoGrade: false,
        grade: { method: "manual", manualReason: "Rechecked" },
        hasPaper: true,
        partialMarks: true,
      }),
    ).toEqual([
      "Your teacher marked this exam by hand.",
      "Your teacher changed this score.",
      "Some incorrect answers earned part marks.",
    ]);
    expect(
      reviewNotes({
        autoGrade: true,
        grade: { method: "manual", manualReason: "Late" },
        hasPaper: true,
        partialMarks: false,
      }),
    ).toEqual(["Your teacher changed this score."]);
  });

  it("R10: a score entered for a student who never sat, with no part-marks line", () => {
    expect(
      reviewNotes({
        autoGrade: true,
        grade: manual,
        hasPaper: false,
        partialMarks: true,
      }),
    ).toEqual(["Your score was entered by your teacher."]);
  });
});

describe("reviewQuestions", () => {
  const q = (id: string): ExamQuestion => ({
    id,
    text: `Question ${id}`,
    kind: "single",
    options: [
      { id: "a", text: "Option a" },
      { id: "b", text: "Option b" },
    ],
    points: 2,
  });

  it("keeps the teacher's order and marks only what the student chose, never the correct option or points", () => {
    const views = reviewQuestions([q("q2"), q("q1")], {
      answers: { q1: ["b"], q2: ["a"] },
      results: { q1: "incorrect", q2: "correct" },
    });
    expect(views.map((v) => [v.number, v.id, v.resultLabel])).toEqual([
      [1, "q2", "Correct"],
      [2, "q1", "Incorrect"],
    ]);
    expect(views[1].options).toEqual([
      { id: "a", text: "Option a", chosen: false },
      { id: "b", text: "Option b", chosen: true },
    ]);
    for (const v of views) {
      expect(v).not.toHaveProperty("points");
      for (const o of v.options) expect(o).not.toHaveProperty("correct");
    }
  });

  it("shows a question missing from the results as not answered, and R10 as questions only", () => {
    const [v] = reviewQuestions([q("q1")], { answers: {}, results: {} });
    expect(v.result).toBe("unanswered");
    const [none] = reviewQuestions([q("q1")], null);
    expect(none.result).toBeNull();
    expect(none.resultLabel).toBeNull();
    expect(none.options.every((o) => !o.chosen)).toBe(true);
  });

  it("the filter keeps incorrect and not answered questions only", () => {
    const views = reviewQuestions([q("a"), q("b"), q("c"), q("d")], {
      answers: {},
      results: { a: "correct", b: "incorrect", c: "unanswered", d: "unmarked" },
    });
    expect(views.filter(needsAnotherLook).map((v) => v.id)).toEqual(["b", "c"]);
  });
});

describe("turnOnReviewState", () => {
  it("shows Turn on review while review is off, and hides it once on", () => {
    expect(turnOnReviewState({ status: "closed" })).toEqual({
      shown: true,
      disabledReason: null,
    });
    expect(turnOnReviewState({ status: "closed", review: true })).toEqual({
      shown: false,
      disabledReason: null,
    });
  });

  it("disables it, with the reason, for an exam finalized before papers were kept (R16)", () => {
    expect(turnOnReviewState({ status: "finalized" }).disabledReason).toContain(
      "finalized before answers were kept",
    );
    expect(
      turnOnReviewState({ status: "finalized", papersKept: true })
        .disabledReason,
    ).toBeNull();
  });
});

describe("reviewRefetchDelay", () => {
  const NOW = Date.UTC(2026, 11, 9, 12, 0, 0);
  it("reads again just after the review opens", () => {
    expect(
      reviewRefetchDelay({ opensAtMs: NOW + 90_000, soon: false }, NOW),
    ).toBe(91_000);
    expect(
      reviewRefetchDelay({ opensAtMs: NOW - 5_000, soon: false }, NOW),
    ).toBe(1_000);
  });

  it("retries after 30 seconds when the server clock is behind the device", () => {
    expect(
      reviewRefetchDelay({ opensAtMs: NOW - 5_000, soon: true }, NOW),
    ).toBe(REVIEW_SOON_RETRY_MS);
  });

  it("does not wait for an opening more than a day away", () => {
    expect(
      reviewRefetchDelay({ opensAtMs: NOW + 25 * 3_600_000, soon: false }, NOW),
    ).toBeNull();
  });
});
