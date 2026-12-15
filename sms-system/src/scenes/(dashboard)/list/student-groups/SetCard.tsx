import { Link } from "react-router-dom";
import { AlertTriangle, Copy, Pencil, Trash2, Users } from "lucide-react";
import { unassigned } from "@/lib/groupSets/setPlanner";
import type { GroupSetRecord, RosterStudent } from "@/lib/groupSets/types";

const ACTION_CLS =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-3 text-sm text-gray-700 ring-1 ring-gray-300 hover:bg-gray-50 active:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 dark:text-gray-200 dark:ring-gray-600 dark:hover:bg-gray-700 dark:active:bg-gray-600";

// One set on the Student Groups list (GROUP_WORK_SPEC.md 7.1): its name, how many groups, and how many of the class's
// students aren't in one, with a warning icon as well as words when any are left out.
export default function SetCard({
  set,
  roster,
  rosterReady,
  canEdit,
  onRename,
  onCopy,
  onDelete,
}: {
  set: GroupSetRecord;
  roster: readonly RosterStudent[];
  rosterReady: boolean;
  canEdit: boolean;
  onRename: () => void;
  /** Copy to next term; absent when there is no later term. */
  onCopy?: () => void;
  onDelete: () => void;
}) {
  const left = rosterReady ? unassigned(set, roster).length : null;
  const groups = set.groups.length;
  return (
    <li className="flex flex-col gap-3 rounded-lg bg-white p-4 ring-1 ring-gray-200 dark:bg-gray-800 dark:ring-gray-700">
      <div className="flex min-w-0 items-start gap-2">
        <Users
          aria-hidden
          className="mt-0.5 size-5 shrink-0 text-gray-500 dark:text-gray-400"
        />
        <h2 className="min-w-0 break-words text-base font-semibold text-gray-900 dark:text-gray-50">
          {set.name}
        </h2>
      </div>
      <p className="text-sm text-gray-700 dark:text-gray-300">
        {groups === 1 ? "1 group" : `${groups} groups`} · Reusable
      </p>
      {left !== null &&
        (left > 0 ? (
          <p className="flex items-center gap-1.5 text-sm text-amber-800 dark:text-amber-200">
            <AlertTriangle aria-hidden className="size-4 shrink-0" />
            {left === 1
              ? "1 student isn't in a group yet."
              : `${left} students aren't in a group yet.`}
          </p>
        ) : (
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Every student is in a group.
          </p>
        ))}
      <div className="mt-auto flex flex-wrap gap-2">
        <Link
          to={`/dashboard/list/student-groups/${set.id}`}
          className={`${ACTION_CLS} font-medium`}
          aria-label={`${canEdit ? "Edit" : "View"} groups in ${set.name}`}
        >
          {canEdit ? "Edit groups" : "View groups"}
        </Link>
        {canEdit && (
          <>
            <button
              type="button"
              onClick={onRename}
              className={ACTION_CLS}
              aria-label={`Rename ${set.name}`}
            >
              <Pencil aria-hidden className="size-4" />
              Rename
            </button>
            <button
              type="button"
              onClick={onCopy}
              disabled={!onCopy}
              title={onCopy ? undefined : "No later term yet"}
              className={`${ACTION_CLS} disabled:cursor-not-allowed disabled:opacity-50`}
              aria-label={
                onCopy
                  ? `Copy ${set.name} to next term`
                  : `Copy ${set.name} to next term: no later term yet`
              }
            >
              <Copy aria-hidden className="size-4" />
              Copy to next term
            </button>
            <button
              type="button"
              onClick={onDelete}
              className={`${ACTION_CLS} text-red-700 dark:text-red-300`}
              aria-label={`Delete ${set.name}`}
            >
              <Trash2 aria-hidden className="size-4" />
              Delete
            </button>
          </>
        )}
      </div>
    </li>
  );
}
