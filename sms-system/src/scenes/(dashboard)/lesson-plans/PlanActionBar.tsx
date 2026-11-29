import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useDeviceOnline } from "@/hooks/useDeviceOnline";
import type { LessonPlan } from "@/hooks/useLessonPlans";
import type { PlanActions } from "@/lib/lessonPlanStatus";
import {
  advanceLessonPlan,
  deleteLessonPlan,
  withdrawLessonPlan,
  type PlanActor,
} from "@/lib/lessonPlanSave";
import { useRefreshLessonPlanReviewCount } from "@/hooks/useLessonPlanReviewCount";
import PlanReviewActions from "./PlanReviewActions";

const BTN =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-gray-300 px-4 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:hover:bg-gray-700";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-medium text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-50";

const auditedOf = (plan: LessonPlan) => ({
  title: plan.title,
  classNames: plan.classNames,
  subjectName: plan.subjectName,
});

// The author's status changes: Submit for review (a teacher), Mark ready (an admin's own plan), and Withdraw. Submitting
// and withdrawing change what waits for review, so the review count refreshes after them.
function AuthorStatusButtons({
  plan,
  actions,
  actor,
  disabled,
  run,
}: {
  plan: LessonPlan;
  actions: PlanActions;
  actor: PlanActor;
  disabled: boolean;
  run: (write: () => Promise<void>) => Promise<void>;
}) {
  const refreshCount = useRefreshLessonPlanReviewCount();
  const audited = auditedOf(plan);
  return (
    <>
      {actions.submit && (
        <button
          type="button"
          className={PRIMARY}
          disabled={disabled}
          onClick={() =>
            run(() =>
              advanceLessonPlan(actor, plan.id, audited, "submitted").then(
                refreshCount,
              ),
            )
          }
        >
          Submit for review
        </button>
      )}
      {actions.markReady && (
        <button
          type="button"
          className={PRIMARY}
          disabled={disabled}
          onClick={() =>
            run(() => advanceLessonPlan(actor, plan.id, audited, "ready"))
          }
        >
          Mark ready
        </button>
      )}
      {actions.withdraw && (
        <button
          type="button"
          className={BTN}
          disabled={disabled}
          onClick={() =>
            run(() =>
              withdrawLessonPlan(actor, plan.id, audited).then(refreshCount),
            )
          }
        >
          Withdraw
        </button>
      )}
    </>
  );
}

// The detail page's actions, only those this person has now (lessonPlanStatus.ts mirrors the rules). Each write needs the
// internet, so while offline the buttons wait and say why. Print is always there.
export default function PlanActionBar({
  plan,
  actions,
  actor,
  onChanged,
}: {
  plan: LessonPlan;
  actions: PlanActions;
  actor: PlanActor | null;
  onChanged: () => void;
}) {
  const navigate = useNavigate();
  const online = useDeviceOnline();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const audited = auditedOf(plan);

  const run = async (
    write: () => Promise<void>,
    after: () => void = onChanged,
  ) => {
    setBusy(true);
    setError(null);
    try {
      await write();
      after();
    } catch {
      setError("That didn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const writes = !!actor && online && !busy;
  return (
    <div className="flex flex-col gap-2 print:hidden">
      <div className="flex flex-wrap gap-2">
        {actions.edit && (
          <Link to={`/dashboard/lesson-plans/${plan.id}/edit`} className={BTN}>
            Edit
          </Link>
        )}
        {actor && (
          <AuthorStatusButtons
            plan={plan}
            actions={actions}
            actor={actor}
            disabled={!writes}
            run={run}
          />
        )}
        {actions.review && actor && (
          <PlanReviewActions plan={plan} actor={actor} onChanged={onChanged} />
        )}
        {actions.duplicate && (
          <Link
            to={`/dashboard/lesson-plans/new?from=${plan.id}`}
            className={BTN}
          >
            Duplicate
          </Link>
        )}
        <button type="button" className={BTN} onClick={() => window.print()}>
          Print
        </button>
        {actions.delete && actor && (
          <button
            type="button"
            className={`${BTN} text-red-700 dark:text-red-300`}
            disabled={!writes}
            onClick={() => setConfirmingDelete(true)}
          >
            Delete
          </button>
        )}
      </div>
      {!online && actor && (
        <p className="text-sm text-amber-800 dark:text-amber-200" role="status">
          You're offline. Changes to this plan need the internet.
        </p>
      )}
      {error && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}
      {confirmingDelete && actor && (
        <ConfirmDialog
          title="Delete this plan?"
          message="The plan and all its sections will be removed. This can't be undone."
          confirmLabel="Delete plan"
          tone="danger"
          busy={busy}
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={() =>
            run(
              () =>
                deleteLessonPlan(actor, plan.id, {
                  ...audited,
                  attachmentIds: plan.attachmentIds,
                }),
              () => navigate("/dashboard/lesson-plans", { replace: true }),
            )
          }
        />
      )}
    </div>
  );
}
