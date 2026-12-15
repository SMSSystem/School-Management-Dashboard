import type { ReactNode } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Pencil,
  Trash2,
} from "lucide-react";

const ICON_BTN =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-gray-700 hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40 dark:text-gray-200 dark:hover:bg-gray-700 dark:active:bg-gray-600";

// One group in the editor (GROUP_WORK_SPEC.md 7.2 and 11.3): a <fieldset> whose <legend> is the group's name, and its
// members as a list. Staff get Rename, Move up, Move down and Remove; each button names the group for screen readers.
export default function GroupFieldset({
  name,
  count,
  warning,
  readOnly,
  first,
  last,
  onRename,
  onUp,
  onDown,
  onRemove,
  children,
}: {
  name: string;
  count: number;
  warning?: string;
  readOnly: boolean;
  first?: boolean;
  last?: boolean;
  onRename?: () => void;
  onUp?: () => void;
  onDown?: () => void;
  onRemove?: () => void;
  children: ReactNode;
}) {
  const manage = !readOnly && !!onRename;
  return (
    <fieldset className="group-fade-in flex min-w-0 flex-col gap-1 rounded-lg p-3 ring-1 ring-gray-200 dark:ring-gray-700">
      <legend className="px-1 text-sm font-semibold text-gray-900 dark:text-gray-50">
        {name}{" "}
        <span className="font-normal text-gray-600 dark:text-gray-400">
          ({count === 1 ? "1 student" : `${count} students`})
        </span>
      </legend>
      {manage && (
        <div className="-mt-1 flex flex-wrap justify-end gap-1">
          <button
            type="button"
            className={ICON_BTN}
            onClick={onRename}
            aria-label={`Rename ${name}`}
          >
            <Pencil aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            className={ICON_BTN}
            onClick={onUp}
            disabled={first}
            aria-label={`Move ${name} up`}
          >
            <ArrowUp aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            className={ICON_BTN}
            onClick={onDown}
            disabled={last}
            aria-label={`Move ${name} down`}
          >
            <ArrowDown aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            className={`${ICON_BTN} text-red-700 dark:text-red-300`}
            onClick={onRemove}
            aria-label={`Remove ${name}`}
          >
            <Trash2 aria-hidden className="size-4" />
          </button>
        </div>
      )}
      {warning && (
        <p className="flex items-center gap-1.5 text-sm text-amber-800 dark:text-amber-200">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          {warning}
        </p>
      )}
      {count === 0 ? (
        <p className="py-2 text-sm text-gray-600 dark:text-gray-400">
          No students yet.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {children}
        </ul>
      )}
    </fieldset>
  );
}
