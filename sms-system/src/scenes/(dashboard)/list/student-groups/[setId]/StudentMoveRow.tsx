import { useId } from "react";
import type { GroupEntry, RosterStudent } from "@/lib/groupSets/types";

const NOT_IN_GROUP = "";

// One student in the editor (GROUP_WORK_SPEC.md 7.2): their name and a native "Move to" select, which works with a
// tap, the keyboard and a screen reader, and opens the phone's own picker. No drag and drop. A student moved since the
// last save is marked in words, not by colour alone.
export default function StudentMoveRow({
  student,
  groupId,
  groups,
  moved,
  readOnly,
  onMove,
  rowRef,
}: {
  student: RosterStudent;
  groupId: string | null;
  groups: readonly GroupEntry[];
  moved: boolean;
  readOnly: boolean;
  onMove: (groupId: string | null) => void;
  /** For the move animation (hooks/useFlip.ts). */
  rowRef?: (el: HTMLLIElement | null) => void;
}) {
  const id = useId();
  return (
    <li
      ref={rowRef}
      className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-1.5"
    >
      <span className="min-w-0 break-words text-sm text-gray-900 dark:text-gray-100">
        {student.name}
        {moved && (
          <span className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 text-xs font-medium text-sky-900 dark:bg-sky-900/50 dark:text-sky-100">
            Moved, not saved
          </span>
        )}
      </span>
      {!readOnly && (
        <>
          <label htmlFor={id} className="sr-only">
            Move {student.name} to
          </label>
          <select
            id={id}
            data-move-uid={student.uid}
            value={groupId ?? NOT_IN_GROUP}
            onChange={(e) =>
              onMove(e.target.value === NOT_IN_GROUP ? null : e.target.value)
            }
            className="min-h-11 max-w-full rounded-md px-2 text-sm ring-[1.5px] ring-gray-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 dark:bg-gray-900 dark:text-gray-100 dark:ring-gray-600"
          >
            <option value={NOT_IN_GROUP}>Not in a group</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </>
      )}
    </li>
  );
}
