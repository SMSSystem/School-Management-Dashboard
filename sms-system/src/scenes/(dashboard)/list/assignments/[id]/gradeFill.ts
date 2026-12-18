import { rubricFill, scoreState, type RubricPicks } from "@/lib/rubricScoring";
import type { Assignment } from "@/lib/assignmentDetailLogic";
import type { RubricCriterion } from "@/types/assessment";

// The grade dialogs' shared parts that aren't components (GradeDialog.tsx and, since PR W3b1, GroupGradeDialog.tsx), kept
// apart so each dialog file exports components only (fast refresh).

// What the rubric's picks put in Score and Max Score: in gradebook mode the total scaled to the column, whose max stays.
function fillFor(
  assignment: Assignment,
  criteria: RubricCriterion[],
  picks: RubricPicks,
  columnMax: number | null,
  maxScoreText: string,
) {
  const gradebookMax =
    assignment.gradingMode === "gradebook"
      ? (columnMax ?? Number(maxScoreText))
      : null;
  return rubricFill(criteria, picks, gradebookMax);
}

// The picks' fill, once at least one criterion is scored (all of them, with `complete`), or null.
export function fillWhen(
  scored: "any" | "complete",
  ...args: Parameters<typeof fillFor>
): { score: string; maxScore: string } | null {
  const kind = scoreState(args[1], args[2]).kind;
  const ok = scored === "complete" ? kind === "complete" : kind !== "none";
  return ok ? fillFor(...args) : null;
}

export const INPUT_CLS =
  "ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm w-full dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100 disabled:opacity-60";
