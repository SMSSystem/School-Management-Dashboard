import { Link, useParams } from "react-router-dom";
import RouteFallback from "@/components/RouteFallback";
import { useAuth } from "@/lib/AuthContext";
import { planActions } from "@/lib/lessonPlanStatus";
import { calendarTermLabel } from "@/lib/lessonPlanWeek";
import { useLessonPlan } from "@/hooks/useLessonPlan";
import { usePrintInLightMode } from "@/hooks/usePrintInLightMode";
import { useLessonPlanTemplate } from "@/hooks/useLessonPlanTemplate";
import { useLessonPlanOutdated } from "@/hooks/useLessonPlanOutdated";
import OutdatedChip from "../OutdatedChip";
import ReviewNote from "../ReviewNote";
import PlanFilesList from "../PlanFilesList";
import PlanReflection from "../PlanReflection";
import StatusChip from "../StatusChip";
import PlanSections from "../PlanSections";
import PlanActionBar from "../PlanActionBar";
import { planActorFrom } from "../planActor";
import { classList, shortDate } from "../lessonPlansView";

// One lesson plan (LESSON_PLANS_FEATURE_SPEC.md section 11.3): its scope, status and review comment, its sections, and
// the actions this person has. Read-only for the spectator and for reviewers until the review screens (LP2). Prints
// cleanly through the browser, at no extra read.

function Facts({
  plan,
  termLabel,
}: {
  plan: NonNullable<ReturnType<typeof useLessonPlan>["plan"]>;
  termLabel: string;
}) {
  const facts: [string, string][] = [
    ["Subject", plan.subjectName],
    [
      plan.classIds.length > 1 ? "Classes" : "Class",
      classList(plan.classNames),
    ],
    [termLabel, plan.termName],
    [
      plan.lessonDates.length > 1 ? "Lessons" : "Lesson",
      plan.lessonDates.map(shortDate).join("; "),
    ],
    ["Week", plan.week > 0 ? String(plan.week) : "—"],
    ...(plan.slotLabels?.length
      ? [
          [
            plan.slotLabels.length > 1 ? "Timetable slots" : "Timetable slot",
            plan.slotLabels.join("; "),
          ] as [string, string],
        ]
      : []),
    ["Teacher", plan.teacherName],
  ];
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const LessonPlanDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const auth = useAuth();
  const { plan, body, reflection, reflectionFailed, loading, error, reload } =
    useLessonPlan(id);
  usePrintInLightMode();
  const { template } = useLessonPlanTemplate();
  const outdated = useLessonPlanOutdated();
  if (loading) return <RouteFallback />;
  if (!plan) {
    return (
      <div
        className="m-2 sm:m-4 rounded-md bg-white p-4 dark:bg-gray-800"
        role="alert"
      >
        <p className="text-sm">
          {error === "failed"
            ? "This plan couldn't be loaded. Check your connection and try again."
            : "This plan doesn't exist, or you can't see it."}
        </p>
        <Link
          to="/dashboard/lesson-plans"
          className="mt-3 inline-block text-sm text-sky-700 underline dark:text-sky-300"
        >
          ← Back to lesson plans
        </Link>
      </div>
    );
  }
  const actor = planActorFrom(auth);
  const actions = planActions(plan, {
    uid: auth.user?.uid ?? "",
    role: auth.role,
    departmentId: auth.departmentId,
  });
  const termLabel = calendarTermLabel(auth.institution?.calendarMode);

  return (
    <article className="m-2 sm:m-4 flex flex-col gap-6 rounded-md bg-white p-3 sm:p-6 dark:bg-gray-800 print:m-0 print:p-0 print:shadow-none">
      <Link
        to="/dashboard/lesson-plans"
        className="self-start text-sm text-sky-700 underline dark:text-sky-300 print:hidden"
      >
        ← Back to lesson plans
      </Link>
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-xl font-semibold">{plan.title}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip status={plan.status} />
            <OutdatedChip reasons={outdated(plan)} />
          </div>
        </div>
        <Facts plan={plan} termLabel={termLabel} />
        <ReviewNote plan={plan} />
        <PlanActionBar
          plan={plan}
          actions={actions}
          actor={actor}
          onChanged={reload}
        />
      </header>
      <PlanSections
        body={body}
        template={template}
        files={
          plan.attachments.length > 0 ? (
            <PlanFilesList
              planId={plan.id}
              planTitle={plan.title}
              files={plan.attachments}
            />
          ) : undefined
        }
      />
      <PlanReflection
        plan={plan}
        reflection={reflection}
        reflectionFailed={reflectionFailed}
        template={template}
        actor={actor}
        onSaved={reload}
      />
    </article>
  );
};

export default LessonPlanDetailPage;
