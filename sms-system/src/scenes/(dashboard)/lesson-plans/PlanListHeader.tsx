import { Link } from "react-router-dom";
import { AlertTriangle, Plus } from "lucide-react";
import { canAuthorPlans, canManagePlans } from "@/lib/lessonPlanStatus";
import TourButton from "@/components/TourButton";

// The Lesson Plans list's heading and actions (LESSON_PLANS_FEATURE_SPEC.md sections 6.3 and 11.2): New plan for
// authors; for admins, the school template, the outdated plans screen, and a warning when plans shown may be outdated;
// and Take a tour once the list has loaded (lib/lessonPlanTourSteps.ts spotlights the ids here).

const LINK_BTN =
  "inline-flex min-h-11 items-center gap-2 rounded-md border border-gray-300 px-4 text-sm font-medium hover:bg-gray-50 dark:border-gray-600 dark:hover:bg-gray-700";

export default function PlanListHeader({
  role,
  outdatedShown,
  showTour,
}: {
  role: string | null;
  /** How many of the plans loaded may be outdated (admins only). */
  outdatedShown: number;
  /** The list has loaded, so every part the tour spotlights is drawn. */
  showTour: boolean;
}) {
  const manages = canManagePlans(role);
  return (
    <>
      {/* The tour spotlights this whole row for the actions: it spans the screen, so the card fits a phone, where the
          buttons wrap under the heading. */}
      <div
        id="tour-lesson-plans-actions"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <h1 id="tour-lesson-plans-heading" className="text-lg font-semibold">
          Lesson Plans
        </h1>
        <div className="flex flex-wrap gap-2">
          {showTour && <TourButton tour="lessonPlans" />}
          {manages && (
            <>
              <Link to="/dashboard/lesson-plans/template" className={LINK_BTN}>
                School template
              </Link>
              <Link to="/dashboard/lesson-plans/outdated" className={LINK_BTN}>
                Outdated plans
              </Link>
            </>
          )}
          {canAuthorPlans(role) && (
            <Link
              to="/dashboard/lesson-plans/new"
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-sky-700 px-4 text-sm font-medium text-white hover:bg-sky-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New plan
            </Link>
          )}
        </div>
      </div>
      {manages && outdatedShown > 0 && (
        <div
          role="status"
          className="mt-4 flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-100"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {outdatedShown} of the plans shown may be outdated.{" "}
            <Link
              to="/dashboard/lesson-plans/outdated"
              className="font-medium underline"
            >
              Check them by term
            </Link>
          </span>
        </div>
      )}
    </>
  );
}
