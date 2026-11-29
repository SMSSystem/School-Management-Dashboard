import { outdatedText, type OutdatedReason } from "@/lib/lessonPlanOutdated";

// A plan's "Outdated" label (LESSON_PLANS_FEATURE_SPEC.md section 6.3): the reason is always in words, so the colour is
// never the only sign. Nothing when the plan is current.
export default function OutdatedChip({
  reasons,
}: {
  reasons: readonly OutdatedReason[];
}) {
  if (reasons.length === 0) return null;
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/50 dark:text-amber-100">
      {outdatedText(reasons)}
    </span>
  );
}
