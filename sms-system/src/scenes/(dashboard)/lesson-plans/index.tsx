import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Pagination from "@/components/Pagination";
import ResultCount from "@/components/ResultCount";
import { useAuth } from "@/lib/AuthContext";
import { PAGE_SIZE } from "@/lib/utils";
import {
  getPersistedFilter,
  setPersistedFilter,
} from "@/lib/filterPersistence";
import { canManagePlans } from "@/lib/lessonPlanStatus";
import { calendarTermLabel } from "@/lib/lessonPlanWeek";
import {
  LESSON_PLANS_PAGE,
  useLessonPlans,
  type LessonPlan,
} from "@/hooks/useLessonPlans";
import { useLessonPlanReviewCount } from "@/hooks/useLessonPlanReviewCount";
import { useLessonPlanOutdated } from "@/hooks/useLessonPlanOutdated";
import PlanListFilters from "./PlanListFilters";
import PlanListHeader from "./PlanListHeader";
import PlanPanel from "./PlanTable";
import PlanTabs from "./PlanTabs";
import {
  NO_FILTERS,
  parsePlanFilters,
  chosenTab,
  scopeFor,
  filterOptions,
  fitPlanFilters,
  tabsFor,
  visiblePlans,
  type PlanFilters,
} from "./lessonPlansView";

// The Lesson Plans list (LESSON_PLANS_FEATURE_SPEC.md section 11.2): the plans this person may read, in tabs by role
// (My plans, To review, My department, All plans), with a search box and filters. A table on wider screens, cards on a
// phone. The To review tab reads only while it is open. The spectator reads; only authors see New plan.

// The search and filters are kept for this tab (filterPersistence, cleared at sign-out), so opening a plan and coming
// back finds the list as it was left.
const FILTER_PAGE = "lessonPlans";

function usePersistedFilters() {
  const [filters, setFilters] = useState<PlanFilters>(() =>
    parsePlanFilters(getPersistedFilter(FILTER_PAGE, "filters")),
  );
  useEffect(() => {
    setPersistedFilter(FILTER_PAGE, "filters", JSON.stringify(filters));
  }, [filters]);
  return [filters, setFilters] as const;
}

// How many of the plans shown may be outdated, for the admin's warning (O5); 0 for anyone else.
function useOutdatedShown(
  role: string | null,
  shown: readonly LessonPlan[],
  outdated: (plan: LessonPlan) => readonly unknown[],
) {
  return useMemo(
    () =>
      canManagePlans(role)
        ? shown.filter((p) => outdated(p).length > 0).length
        : 0,
    [role, shown, outdated],
  );
}

const LessonPlansPage = () => {
  const { role, user, institution } = useAuth();
  const [params, setParams] = useSearchParams();
  const [pages, setPages] = useState(1);
  const tabs = tabsFor(role);
  const tab = chosenTab(params.get("tab"), role) ?? "mine";
  const { plans, loading, error, capped } = useLessonPlans(
    pages,
    scopeFor(tab),
  );
  const reviewCount = useLessonPlanReviewCount();
  const outdated = useLessonPlanOutdated();
  const [filters, setFilters] = usePersistedFilters();
  const [page, setPage] = useState(1);
  const uid = user?.uid ?? "";
  const termLabel = calendarTermLabel(institution?.calendarMode);

  const options = useMemo(
    () => filterOptions(plans, filters),
    [plans, filters],
  );
  const shown = useMemo(
    () => visiblePlans(plans, tab, uid, filters),
    [plans, tab, uid, filters],
  );
  const total = useMemo(
    () => visiblePlans(plans, tab, uid, NO_FILTERS).length,
    [plans, tab, uid],
  );
  const paginated = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const outdatedShown = useOutdatedShown(role, shown, outdated);

  return (
    <div className="bg-white dark:bg-gray-800 p-3 sm:p-4 rounded-md flex-1 m-2 sm:m-4 flex flex-col min-w-0">
      <PlanListHeader
        role={role}
        outdatedShown={outdatedShown}
        showTour={!loading}
      />
      <PlanTabs
        tabs={tabs}
        tab={tab}
        reviewCount={reviewCount}
        onChange={(t) => {
          setParams({ tab: t }, { replace: true });
          setPage(1);
          setPages(1);
        }}
      />
      <PlanListFilters
        filters={filters}
        options={options}
        termLabel={termLabel}
        onChange={(next) => {
          setFilters((f) =>
            fitPlanFilters(plans, { ...f, ...next }, Object.keys(next)),
          );
          setPage(1);
        }}
      />
      <div className="mt-3">
        <ResultCount
          matching={shown.length}
          total={total}
          page={page}
          singular="plan"
          plural="plans"
          loading={loading}
        />
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-500">
          {error}
        </p>
      )}
      <div id="tour-lesson-plans-list">
        <PlanPanel
          tab={tab}
          labelledByTab={tabs.length > 1}
          plans={paginated}
          loading={loading}
          empty={shown.length === 0}
          anyInTab={total > 0}
          outdated={outdated}
        />
      </div>
      <Pagination
        total={shown.length}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
      />
      {capped && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-gray-600 dark:text-gray-300">
          <span>Showing the {LESSON_PLANS_PAGE * pages} newest plans.</span>
          <button
            type="button"
            onClick={() => setPages((n) => n + 1)}
            className="min-h-11 rounded-md border border-gray-300 px-3 dark:border-gray-600"
          >
            Load more
          </button>
        </div>
      )}
    </div>
  );
};

export default LessonPlansPage;
