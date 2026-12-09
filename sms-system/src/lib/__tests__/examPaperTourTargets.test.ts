// The online exam paper tours (EXAM_PAPER_REVIEW_SPEC.md §8.5, R28): the staff results page's and the student's
// review. A step whose target has gone shows its spotlight in the wrong place and nothing else would notice, so every
// target is pinned to the pages' source, with the role filter and the rule that each button shows only once every
// target is on the page.
import { describe, expect, it } from "vitest";
import type { Role } from "@/types/people";
import { examResultsTourSteps } from "../examResultsTourSteps";
import { examReviewTourSteps } from "../examReviewTourSteps";
import tourStepsRaw from "../useTourSteps.ts?raw";
import buttonRaw from "../../components/TourButton.tsx?raw";
import resultsRaw from "../../scenes/(dashboard)/list/exams/results/index.tsx?raw";
import summaryRaw from "../../components/exam/results/ResultsSummary.tsx?raw";
import toolbarRaw from "../../components/exam/results/ResultsToolbar.tsx?raw";
import reviewRaw from "../../scenes/(dashboard)/list/exams/review/index.tsx?raw";
import scoreBoxRaw from "../../components/exam/take/ExamScoreBox.tsx?raw";
import { flat } from "./sourceText";

const STAFF: Role[] = [
  "institution_admin",
  "senior_teacher",
  "regular_teacher",
];
const OTHERS: Role[] = ["super_admin", "student", "parent"];
const resultsSources = flat(resultsRaw + summaryRaw + toolbarRaw);
const reviewSources = flat(reviewRaw + scoreBoxRaw);
const selectors = (steps: { selector?: string }[]) =>
  steps.map((s) => s.selector).filter(Boolean) as string[];
const text = (steps: { title: string; content: unknown }[]) =>
  steps.map((s) => `${s.title} ${String(s.content)}`).join(" ");
// Every target is written as id="…": on an element, or on ExamScoreBox, which passes it on (pinned below).
const hasTarget = (sources: string, selector: string) =>
  sources.includes(flat(`id="${selector.slice(1)}"`));

describe("the exam paper tours", () => {
  it("are registered, and started only by the pages' own button", () => {
    const registry = flat(tourStepsRaw);
    expect(registry).toContain(
      flat("{ tour: 'examResults', steps: examResultsTourSteps(role) }"),
    );
    expect(registry).toContain(
      flat("{ tour: 'examReview', steps: examReviewTourSteps(role) }"),
    );
    expect(flat(buttonRaw)).toContain(flat('| "examResults"'));
    expect(flat(buttonRaw)).toContain(flat('| "examReview"'));
  });

  it("offer the results tour once the class list has drawn", () => {
    expect(flat(resultsRaw)).toContain(
      flat('{!r.rosterLoading && <TourButton tour="examResults" />}'),
    );
  });

  it("offer the review tour only with a paper and a score", () => {
    expect(flat(reviewRaw)).toContain(
      flat("const showTour = data.paper !== null && score !== null;"),
    );
    expect(flat(reviewRaw)).toContain(flat("{heading(showTour)}"));
    expect(flat(reviewRaw)).toContain(
      flat('{tour && <TourButton tour="examReview" />}'),
    );
    expect(flat(scoreBoxRaw)).toContain(flat("id={id}"));
  });

  it.each([...STAFF, "spectator" as Role])(
    "target only ids on the results page, for %s",
    (role) => {
      const found = selectors(examResultsTourSteps(role));
      expect(found.length).toBe(4);
      for (const selector of found)
        expect(hasTarget(resultsSources, selector), selector).toBe(true);
    },
  );

  it("target only ids on the review page", () => {
    const found = selectors(examReviewTourSteps("student"));
    expect(found.length).toBe(4);
    for (const selector of found)
      expect(hasTarget(reviewSources, selector), selector).toBe(true);
  });

  it.each(STAFF)(
    "tell staff about review and Turn on review, for %s",
    (role) => {
      const all = text(examResultsTourSteps(role));
      expect(all).toContain("Turn on review");
      expect(all).toContain("Download PDF");
    },
  );

  it("keep the spectator's results tour read-only", () => {
    const all = text(examResultsTourSteps("spectator"));
    for (const word of [
      "Grade now",
      "Release",
      "Finalize",
      "Download",
      "Turn on review",
      "extra time",
      "re-grade",
    ])
      expect(all).not.toContain(word);
  });

  it("never tell a student the correct answers", () => {
    expect(text(examReviewTourSteps("student"))).not.toMatch(
      /correct answer is/i,
    );
    expect(text(examReviewTourSteps("student"))).toContain(
      "The correct answers and the points are not shown",
    );
  });

  it.each(OTHERS)("give the results heading alone to %s", (role) => {
    expect(selectors(examResultsTourSteps(role))).toEqual([
      "#tour-exam-results-heading",
    ]);
  });

  it.each([...STAFF, "spectator", "parent", "super_admin"] as Role[])(
    "give the review heading alone to %s",
    (role) => {
      expect(selectors(examReviewTourSteps(role))).toEqual([
        "#tour-exam-review-heading",
      ]);
    },
  );
});
