import type { LessonPlanDocument } from "@/types/lessonPlans";

// The latest review above a plan's sections (LESSON_PLANS_FEATURE_SPEC.md section 11.3): who reviewed or returned it,
// when, and their comment. Shown on a returned or reviewed plan, on the detail page and above a returned plan's editor.
export default function ReviewNote({
  plan,
}: {
  plan: Pick<
    LessonPlanDocument,
    "status" | "reviewComment" | "reviewedByName" | "reviewedAt"
  >;
}) {
  if (plan.status !== "returned" && plan.status !== "reviewed") return null;
  const returned = plan.status === "returned";
  const when = plan.reviewedAt?.toDate?.().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const by = plan.reviewedByName ? ` by ${plan.reviewedByName}` : "";
  if (!returned && !plan.reviewComment && !by) return null;
  return (
    <div
      className={`rounded-md border p-3 text-sm ${
        returned
          ? "border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/30"
          : "border-green-300 bg-green-50 dark:border-green-700 dark:bg-green-900/30"
      }`}
    >
      <p className="font-medium">
        {returned ? "Returned" : "Reviewed"}
        {by}
        {when ? ` on ${when}` : ""}
      </p>
      {plan.reviewComment && (
        <p className="mt-1 whitespace-pre-line">{plan.reviewComment}</p>
      )}
    </div>
  );
}
