import type { StoredNonSchoolDay } from "@/lib/nonSchoolDaysSave";
import { shortDate } from "@/lib/blockDates";

const dayOf = (d: StoredNonSchoolDay) => (d.date ?? d.startDate) as string;
const byDate = (days: StoredNonSchoolDay[]) =>
  [...days].sort((a, b) => dayOf(a).localeCompare(dayOf(b)));

/**
 * The days off a shorter block leaves outside its dates (SESSION_CHANGES_SPEC.md 6.1): the ones an admin added can be
 * deleted with the save (unticked by default); public holidays from the rules can't be deleted (H9), so they are
 * listed as kept and count again if the block grows back over them.
 */
export function DaysOffOutside({
  deletable,
  kept,
  deleteIds,
  onDeleteIds,
}: {
  deletable: StoredNonSchoolDay[];
  kept: StoredNonSchoolDay[];
  deleteIds: string[];
  onDeleteIds: (ids: string[]) => void;
}) {
  if (deletable.length === 0 && kept.length === 0) return null;
  const toggle = (id: string, on: boolean) =>
    onDeleteIds(on ? [...deleteIds, id] : deleteIds.filter((x) => x !== id));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium text-gray-700 dark:text-gray-200">
        Days off outside the new dates
      </legend>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        They stop counting outside the block's dates.
      </p>
      {byDate(deletable).map((d) => (
        <label
          key={d.id}
          className="flex min-h-11 items-center gap-2 text-sm text-gray-700 dark:text-gray-200"
        >
          <input
            type="checkbox"
            title={`Delete ${d.reason}`}
            checked={deleteIds.includes(d.id)}
            onChange={(e) => toggle(d.id, e.target.checked)}
          />
          Delete {d.reason} ({shortDate(dayOf(d))})
        </label>
      ))}
      {kept.length > 0 && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Public holidays can't be deleted, so these stay:{" "}
          {byDate(kept)
            .map((d) => d.reason)
            .join(", ")}
          . They count again if the block grows back over them.
        </p>
      )}
    </fieldset>
  );
}
