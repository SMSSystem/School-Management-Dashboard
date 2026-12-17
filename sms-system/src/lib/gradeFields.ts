import { deleteField } from "firebase/firestore";
import type { RubricScoring } from "./rubricScoring";

// The grade fields a grade writes on a submission, a student's or a group's (grading.ts, groupGradingBatches.ts). No
// app database here, so the rules tests build the same writes.

/**
 * The submission"s feedback and rubric fields at a grade. Feedback is written, or removed when empty, so clearing it on
 * a re-grade doesn"t leave the old text. Rubric scores are written, removed when null, or left alone when undefined, so
 * a grade saved before the grid loaded doesn"t remove the saved scores.
 */
export function feedbackAndRubricFields(
  feedback: string | undefined,
  scoring: RubricScoring | null | undefined,
) {
  const rubric =
    scoring === undefined
      ? {}
      : scoring
        ? {
            rubricScores: scoring.scores,
            rubricTotal: scoring.total,
            rubricMax: scoring.max,
          }
        : {
            rubricScores: deleteField(),
            rubricTotal: deleteField(),
            rubricMax: deleteField(),
          };
  return { feedback: feedback ? feedback : deleteField(), ...rubric };
}
