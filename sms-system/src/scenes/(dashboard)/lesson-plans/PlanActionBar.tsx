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

const BTN =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-gray-300 px-4 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:hover:bg-gray-700";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-medium text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-50";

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
  const audited = {
    title: plan.title,
    classNames: plan.classNames,
    subjectName: plan.subjectName,
  };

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
        {actions.submit && actor && (
          <button
            type="button"
            className={PRIMARY}
            disabled={!writes}
            onClick={() =>
              run(() => advanceLessonPlan(actor, plan.id, audited, "submitted"))
            }
          >
            Submit for review
          </button>
        )}
        {actions.markReady && actor && (
          <button
            type="button"
            className={PRIMARY}
            disabled={!writes}
            onClick={() =>
              run(() => advanceLessonPlan(actor, plan.id, audited, "ready"))
            }
          >
            Mark ready
          </button>
        )}
        {actions.withdraw && actor && (
          <button
            type="button"
            className={BTN}
            disabled={!writes}
            onClick={() =>
              run(() => withdrawLessonPlan(actor, plan.id, audited))
            }
          >
            Withdraw
          </button>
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
