import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, Plus } from "lucide-react";
import Table from "@/components/Table";
import Pagination from "@/components/Pagination";
import ResultCount from "@/components/ResultCount";
import { useAuth } from "@/lib/AuthContext";
import { PAGE_SIZE } from "@/lib/utils";
import { canAuthorPlans } from "@/lib/lessonPlanStatus";
import { calendarTermLabel } from "@/lib/lessonPlanWeek";
import {
  LESSON_PLANS_PAGE,
  useLessonPlans,
  type LessonPlan,
} from "@/hooks/useLessonPlans";
import StatusChip from "./StatusChip";
import PlanListFilters from "./PlanListFilters";
import {
  NO_FILTERS,
  TAB_LABEL,
  chosenTab,
  classList,
  filterOptions,
  shortDate,
  tabsFor,
  visiblePlans,
  type PlanFilters,
  type PlanTab,
} from "./lessonPlansView";

// The Lesson Plans list (LESSON_PLANS_FEATURE_SPEC.md section 11.2): the plans this person may read, in tabs by role
// (My plans, My department, All plans), with a search box and filters. A table on wider screens, cards on a phone. The
// spectator reads; only authors see New plan.

const COLUMNS = (withTeacher: boolean) => [
  { header: "Title", accessor: "title" },
  { header: "Subject", accessor: "subject", className: "hidden md:table-cell" },
  { header: "Classes", accessor: "classes", className: "hidden lg:table-cell" },
  {
    header: "First lesson",
    accessor: "date",
    className: "hidden md:table-cell",
  },
  { header: "Week", accessor: "week", className: "hidden lg:table-cell" },
  ...(withTeacher
    ? [
        {
          header: "Teacher",
          accessor: "teacher",
          className: "hidden lg:table-cell",
        },
      ]
    : []),
  { header: "Status", accessor: "status" },
];

const ROW_CLS =
  "border-b border-gray-200 dark:border-gray-700 text-sm hover:bg-slate-50 dark:hover:bg-gray-700/50";

function PlanRow({
  plan,
  withTeacher,
}: {
  plan: LessonPlan;
  withTeacher: boolean;
}) {
  return (
    <tr className={ROW_CLS}>
      <td className="py-3 pr-3">
        <Link
          to={`/dashboard/lesson-plans/${plan.id}`}
          className="font-medium text-sky-700 underline-offset-2 hover:underline dark:text-sky-300"
        >
          {plan.title}
        </Link>
      </td>
      <td className="hidden md:table-cell pr-3">{plan.subjectName}</td>
      <td className="hidden lg:table-cell pr-3">
        {classList(plan.classNames)}
      </td>
      <td className="hidden md:table-cell pr-3">
        {shortDate(plan.firstLessonDate)}
      </td>
      <td className="hidden lg:table-cell pr-3">
        {plan.week > 0 ? plan.week : "—"}
      </td>
      {withTeacher && (
        <td className="hidden lg:table-cell pr-3">{plan.teacherName}</td>
      )}
      <td className="py-3">
        <StatusChip status={plan.status} />
      </td>
    </tr>
  );
}

function PlanCard({
  plan,
  withTeacher,
}: {
  plan: LessonPlan;
  withTeacher: boolean;
}) {
  return (
    <li className="border-b border-gray-200 dark:border-gray-700">
      <Link
        to={`/dashboard/lesson-plans/${plan.id}`}
        className="flex min-h-11 items-center gap-3 py-3 text-left"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-start justify-between gap-2">
            <span className="font-medium">{plan.title}</span>
            <StatusChip status={plan.status} />
          </span>
          <span className="text-sm text-gray-600 dark:text-gray-300">
            {plan.subjectName} · {classList(plan.classNames)}
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {shortDate(plan.firstLessonDate)}
            {plan.week > 0 ? ` · Week ${plan.week}` : ""}
            {withTeacher ? ` · ${plan.teacherName}` : ""}
          </span>
        </span>
        <ChevronRight
          className="h-4 w-4 shrink-0 text-gray-400"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}

function PlanTabs({
  tabs,
  tab,
  onChange,
}: {
  tabs: PlanTab[];
  tab: PlanTab;
  onChange: (t: PlanTab) => void;
}) {
  if (tabs.length < 2) return null;
  return (
    <div
      role="tablist"
      aria-label="Which plans"
      className="mt-4 flex gap-2 border-b border-gray-200 dark:border-gray-700"
    >
      {tabs.map((t) => (
        <button
          key={t}
          type="button"
          role="tab"
          aria-selected={t === tab}
          onClick={() => onChange(t)}
          className={`min-h-11 px-3 text-sm font-medium border-b-2 -mb-px ${
            t === tab
              ? "border-sky-600 text-sky-700 dark:border-sky-400 dark:text-sky-300"
              : "border-transparent text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
          }`}
        >
          {TAB_LABEL[t]}
        </button>
      ))}
    </div>
  );
}

const LessonPlansPage = () => {
  const { role, user, institution } = useAuth();
  const [params, setParams] = useSearchParams();
  const [pages, setPages] = useState(1);
  const { plans, loading, error, capped } = useLessonPlans(pages);
  const [filters, setFilters] = useState<PlanFilters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const tabs = tabsFor(role);
  const tab = chosenTab(params.get("tab"), role) ?? "mine";
  const uid = user?.uid ?? "";
  const withTeacher = tab !== "mine";
  const termLabel = calendarTermLabel(institution?.calendarMode);

  const options = useMemo(() => filterOptions(plans), [plans]);
  const shown = useMemo(
    () => visiblePlans(plans, tab, uid, filters),
    [plans, tab, uid, filters],
  );
  const total = useMemo(
    () => visiblePlans(plans, tab, uid, NO_FILTERS).length,
    [plans, tab, uid],
  );
  const paginated = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="bg-white dark:bg-gray-800 p-3 sm:p-4 rounded-md flex-1 m-2 sm:m-4 flex flex-col min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Lesson Plans</h1>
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
      <PlanTabs
        tabs={tabs}
        tab={tab}
        onChange={(t) => {
          setParams({ tab: t }, { replace: true });
          setPage(1);
        }}
      />
      <PlanListFilters
        filters={filters}
        options={options}
        termLabel={termLabel}
        onChange={(next) => {
          setFilters((f) => ({ ...f, ...next }));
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
      <div role="tabpanel" aria-label={TAB_LABEL[tab]}>
        {!loading && shown.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-600 dark:text-gray-300">
            {total === 0
              ? "No lesson plans here yet."
              : "No plans match these filters."}
          </p>
        ) : (
          <Table
            columns={COLUMNS(withTeacher)}
            renderRow={(plan) => (
              <PlanRow key={plan.id} plan={plan} withTeacher={withTeacher} />
            )}
            renderCard={(plan) => (
              <PlanCard key={plan.id} plan={plan} withTeacher={withTeacher} />
            )}
            data={paginated}
            loading={loading}
          />
        )}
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
