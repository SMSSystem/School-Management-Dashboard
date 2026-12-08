import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PaperQuestion from "../../components/exam/paper/PaperQuestion";
import type { ExamQuestion, ExamQuestionResult } from "@/types/exams";

// One question of a student's paper on the staff screen (EXAM_PAPER_REVIEW_SPEC.md §8.1 and §11): the number as a
// heading, the options marked "Chosen" and "Correct answer" in words, the result in words (its mark is decoration only)
// and the points; before grading there is no result.

const question: ExamQuestion = {
  id: "q1",
  text: "Which are primary colours?",
  kind: "multiple",
  options: [
    { id: "a", text: "Red" },
    { id: "b", text: "Green" },
    { id: "c", text: "Blue" },
  ],
  points: 2,
};

// React's server markup puts <!-- --> between adjacent text pieces; the words are read without them.
const render = (
  chosen: string[] | undefined,
  result: ExamQuestionResult | undefined,
) =>
  renderToStaticMarkup(
    createElement(PaperQuestion, {
      number: 3,
      question,
      chosen,
      correctIds: ["a", "c"],
      scoringMode: "partial",
      result,
      pictureSrc: undefined,
    }),
  )
    .split("<!-- -->")
    .join("");

// The <li> of one option, by its text.
const optionOf = (html: string, text: string): string => {
  const at = html.indexOf(`<span>${text}</span>`);
  expect(at, text).toBeGreaterThan(-1);
  return html.slice(html.lastIndexOf("<li", at), html.indexOf("</li>", at));
};

describe("a question of the staff paper", () => {
  const graded = render(["a", "b"], "incorrect");

  it("is a section headed by its number", () => {
    expect(graded).toMatch(/<section[^>]*aria-labelledby="paper-q-q1"/);
    expect(graded).toContain('<h2 id="paper-q-q1"');
    expect(graded).toContain("Question 3</h2>");
    expect(graded).toContain('aria-label="Options of question 3"');
  });

  it("marks the chosen and the correct options in words", () => {
    const red = optionOf(graded, "Red");
    expect(red).toContain("Chosen");
    expect(red).toContain("Correct answer");
    const green = optionOf(graded, "Green");
    expect(green).toContain("Chosen");
    expect(green).not.toContain("Correct answer");
    const blue = optionOf(graded, "Blue");
    expect(blue).not.toContain("Chosen");
    expect(blue).toContain("Correct answer");
  });

  it("gives the result in words, with its mark hidden from screen readers, and the points", () => {
    expect(graded).toContain('<span aria-hidden="true">✗ </span>Incorrect');
    expect(graded).toMatch(/Points: \d+(\.\d+)? \/ 2</);
  });

  it("shows no result and no points earned before grading", () => {
    const before = render(["a"], undefined);
    expect(before).not.toContain("Incorrect");
    expect(before).not.toContain("Correct</span>");
    expect(before).toContain("Points: — / 2<");
    expect(optionOf(before, "Red")).toContain("Chosen");
  });
});
