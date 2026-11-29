import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import Table from "@/components/Table";
import type { LessonPlan } from "@/hooks/useLessonPlans";
import type { OutdatedReason } from "@/lib/lessonPlanOutdated";
import StatusChip from "./StatusChip";
import OutdatedChip from "./OutdatedChip";
import {
  PANEL_ID,
  TAB_LABEL,
  classList,
  shortDate,
  tabId,
  type PlanTab,
} from "./lessonPlansView";

// The Lesson Plans list's plans for the chosen tab (LESSON_PLANS_FEATURE_SPEC.md section 11.2): a table on wider screens,
// cards on a phone, each with its status and, when it may be outdated, why.

type Outdated = (plan: LessonPlan) => OutdatedReason[];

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

type RowProps = { plan: LessonPlan; withTeacher: boolean; outdated: Outdated };

function PlanRow({ plan, withTeacher, outdated }: RowProps) {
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
        <span className="flex flex-wrap gap-1">
          <StatusChip status={plan.status} />
          <OutdatedChip reasons={outdated(plan)} />
        </span>
      </td>
    </tr>
  );
}

function PlanCard({ plan, withTeacher, outdated }: RowProps) {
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
          <OutdatedChip reasons={outdated(plan)} />
        </span>
        <ChevronRight
          className="h-4 w-4 shrink-0 text-gray-400"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}

/** The chosen tab's plans: a table (cards on a phone), or a short note when none show. */
export default function PlanPanel({
  tab,
  labelledByTab,
  plans,
  loading,
  empty,
  anyInTab,
  outdated,
}: {
  tab: PlanTab;
  labelledByTab: boolean;
  plans: LessonPlan[];
  loading: boolean;
  empty: boolean;
  anyInTab: boolean;
  outdated: Outdated;
}) {
  const withTeacher = tab !== "mine";
  const label = labelledByTab
    ? { "aria-labelledby": tabId(tab) }
    : { "aria-label": TAB_LABEL[tab] };
  const none =
    tab === "review"
      ? "No plans are waiting for your review."
      : "No lesson plans here yet.";
  return (
    <div id={PANEL_ID} role="tabpanel" {...label}>
      {!loading && empty ? (
        <p className="py-8 text-center text-sm text-gray-600 dark:text-gray-300">
          {anyInTab ? "No plans match these filters." : none}
        </p>
      ) : (
        <Table
          columns={COLUMNS(withTeacher)}
          renderRow={(plan) => (
            <PlanRow
              key={plan.id}
              plan={plan}
              withTeacher={withTeacher}
              outdated={outdated}
            />
          )}
          renderCard={(plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              withTeacher={withTeacher}
              outdated={outdated}
            />
          )}
          data={plans}
          loading={loading}
        />
      )}
    </div>
  );
}
