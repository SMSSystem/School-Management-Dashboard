import type { StoredNonSchoolDay } from "@/lib/nonSchoolDaysSave";
import {
  holidayDateText,
  holidaySourceText,
  holidayTag,
} from "@/lib/holidayManagerLogic";

// One day off in the holiday manager's list (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md 7.4): its date, name,
// kind, tag and state, as a card on phones and a row from md up. A turned-off day stays, greyed with "Off" as text, so
// it can be turned back on. Delete is only for days an admin added; a holiday from the rules is turned off (H9).

const ACTION_CLS =
  "inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-sky-700 hover:bg-sky-50 disabled:opacity-50 dark:text-sky-300 dark:hover:bg-sky-950/40";

export function NonSchoolDayRow({
  day: n,
  mayEdit,
  busy,
  onEdit,
  onToggle,
  onDelete,
}: {
  day: StoredNonSchoolDay;
  mayEdit: boolean;
  /** A write on this row is running. */
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const tag = holidayTag(n);
  return (
    <li
      className={`flex flex-col gap-2 rounded-md border px-3 py-2 md:flex-row md:items-center md:justify-between ${
        n.isActive
          ? "border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-950"
          : "border-gray-200 bg-gray-50 text-gray-500 dark:border-gray-800 dark:bg-gray-900"
      }`}
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
          {n.reason}
          {!n.isActive && (
            <span className="ml-2 rounded bg-gray-200 px-1.5 py-0.5 text-xs font-semibold text-gray-700 dark:bg-gray-700 dark:text-gray-200">
              Off
            </span>
          )}
        </p>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {holidayDateText(n)} · {holidaySourceText(n)}
          {tag && (
            <span className="ml-2 rounded bg-sky-50 px-1.5 py-0.5 text-xs font-medium text-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
              {tag}
            </span>
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-1 md:shrink-0">
        {mayEdit && (
          <button
            id={`tour-academic-calendar-nsd-edit-${n.id}`}
            type="button"
            onClick={onEdit}
            disabled={busy}
            aria-label={`Edit ${n.reason}`}
            className={ACTION_CLS}
          >
            Edit
          </button>
        )}
        {mayEdit && (
          <button
            id={`tour-academic-calendar-nsd-toggle-${n.id}`}
            type="button"
            onClick={onToggle}
            disabled={busy}
            aria-label={`${busy ? "Saving" : n.isActive ? "Turn off" : "Turn on"} ${n.reason}`}
            className={ACTION_CLS}
          >
            {busy ? "Saving…" : n.isActive ? "Turn off" : "Turn on"}
          </button>
        )}
        {mayEdit && !n.holidayKey && (
          <button
            id={`tour-academic-calendar-nsd-delete-${n.id}`}
            type="button"
            onClick={onDelete}
            disabled={busy}
            aria-label={`Delete ${n.reason}`}
            className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:text-red-300 dark:hover:bg-red-950/40"
          >
            Delete
          </button>
        )}
      </div>
    </li>
  );
}
