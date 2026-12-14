import { ungradedBadgeText } from "@/lib/ungradedReminder";

// The Assignments list's badge and filter for the ungraded-work reminder (SUBMISSION_FILES_SPEC.md S28, section 8.1).
// The badge is words, not colour alone; there is nothing to dismiss.

/** "{n} ungraded" on a row whose term ends within 14 days, when it has ungraded work. */
export function UngradedBadge({ count }: { count: number | undefined }) {
  if (!count) return null;
  return (
    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
      {ungradedBadgeText(count)}
    </span>
  );
}

/** The "Has ungraded work" filter: a checkbox, so its state is read out as checked or not. */
export function UngradedFilterToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-gray-300 dark:border-gray-600"
      />
      Has ungraded work
    </label>
  );
}
