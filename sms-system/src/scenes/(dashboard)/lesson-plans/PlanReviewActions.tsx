import { useState } from "react";
import { useDeviceOnline } from "@/hooks/useDeviceOnline";
import { useRefreshLessonPlanReviewCount } from "@/hooks/useLessonPlanReviewCount";
import type { LessonPlan } from "@/hooks/useLessonPlans";
import { reviewLessonPlan, type PlanActor } from "@/lib/lessonPlanSave";
import ReviewDialog, { type ReviewDecision } from "./ReviewDialog";

const BTN =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-gray-300 px-4 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:hover:bg-gray-700";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-sky-700 px-4 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-50";

// A reviewer's two buttons on a submitted plan, each opening ReviewDialog. Shown only when lessonPlanStatus.ts says this
// person reviews this plan now, which mirrors the rules; the review count refreshes after a decision.
export default function PlanReviewActions({
  plan,
  actor,
  onChanged,
}: {
  plan: LessonPlan;
  actor: PlanActor;
  onChanged: () => void;
}) {
  const online = useDeviceOnline();
  const refreshCount = useRefreshLessonPlanReviewCount();
  const [decision, setDecision] = useState<ReviewDecision | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decide = async (comment: string) => {
    if (!decision) return;
    setBusy(true);
    setError(null);
    try {
      await reviewLessonPlan(
        actor,
        plan.id,
        {
          title: plan.title,
          classNames: plan.classNames,
          subjectName: plan.subjectName,
        },
        decision,
        comment,
      );
      setDecision(null);
      refreshCount();
      onChanged();
    } catch {
      setError("That didn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className={PRIMARY}
        disabled={!online}
        onClick={() => setDecision("reviewed")}
      >
        Mark reviewed
      </button>
      <button
        type="button"
        className={BTN}
        disabled={!online}
        onClick={() => setDecision("returned")}
      >
        Return with comment
      </button>
      {decision && (
        <ReviewDialog
          decision={decision}
          busy={busy}
          online={online}
          error={error}
          onConfirm={(comment) => void decide(comment)}
          onCancel={() => {
            setDecision(null);
            setError(null);
          }}
        />
      )}
    </>
  );
}
