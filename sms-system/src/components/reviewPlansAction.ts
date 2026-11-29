import { NotebookPen } from "lucide-react";
import { PURPLE_CARD, type QuickAction } from "./QuickActionsPanel";

/** The Home card for reviewers (LESSON_PLANS_FEATURE_SPEC.md O6): opens the To review tab and says how many plans wait. */
export const reviewPlansAction = (count: number): QuickAction => ({
  label: "Review lesson plans",
  description:
    count > 0
      ? `${count} plan${count === 1 ? "" : "s"} waiting for review`
      : "No plans waiting for review",
  Icon: NotebookPen,
  href: "/dashboard/lesson-plans?tab=review",
  colorClasses: PURPLE_CARD,
});
