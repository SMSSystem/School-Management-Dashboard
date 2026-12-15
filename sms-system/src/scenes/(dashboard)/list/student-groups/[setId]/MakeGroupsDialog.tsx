import { useId, useMemo, useState, type FormEvent } from "react";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
} from "@/components/dialogStyles";
import {
  groupSizeRange,
  groupSizes,
  makeGroups,
  sizesLabel,
  type MakeOrder,
} from "@/lib/groupSets/makeGroups";
import type { GroupSetBody, RosterStudent } from "@/lib/groupSets/types";

type Made = Pick<GroupSetBody, "groups" | "memberGroup">;

// Make groups of N (GROUP_WORK_SPEC.md section 7.2, PR W1b): pick N and Random or By name, see the groups, then Apply.
// The new groups replace the set's groups in the editor; nothing is saved until Save.
export default function MakeGroupsDialog({
  roster,
  hasGroups,
  onApply,
  onClose,
}: {
  roster: readonly RosterStudent[];
  /** Whether the set has groups now, so the dialog can say they'll be replaced. */
  hasGroups: boolean;
  onApply: (made: Made) => void;
  onClose: () => void;
}) {
  const id = useId();
  const { min, max } = groupSizeRange(roster.length);
  const [size, setSize] = useState(String(Math.min(max, Math.max(min, 2))));
  const [order, setOrder] = useState<MakeOrder>("random");
  const [shuffle, setShuffle] = useState(0);
  const n = Number(size);
  const valid =
    roster.length >= 2 && Number.isInteger(n) && n >= min && n <= max;
  const made = useMemo<Made | null>(
    () => (valid ? makeGroups(roster, n, order) : null),
    // `shuffle` makes a new random preview on request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roster, n, order, valid, shuffle],
  );
  const names = new Map(roster.map((s) => [s.uid, s.name]));
  const membersOf = (groupId: string) =>
    Object.entries(made?.memberGroup ?? {})
      .filter(([, g]) => g === groupId)
      .map(([uid]) => names.get(uid) ?? "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!made) return;
    onApply(made);
    onClose();
  };

  return (
    <DialogShell title="Make groups" onClose={onClose} wide>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {roster.length < 2 ? (
          <p className="text-sm text-gray-700 dark:text-gray-200">
            The class needs at least 2 students who take the subject.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <label
                htmlFor={`${id}-size`}
                className="text-sm font-medium text-gray-700 dark:text-gray-200"
              >
                Students in each group
              </label>
              <input
                id={`${id}-size`}
                data-autofocus
                type="number"
                inputMode="numeric"
                min={min}
                max={max}
                value={size}
                onChange={(e) => setSize(e.target.value)}
                aria-describedby={`${id}-size-help`}
                aria-invalid={valid ? undefined : true}
                className="min-h-11 w-28 rounded-md px-3 text-sm ring-[1.5px] ring-gray-300 focus-visible:outline-2 focus-visible:outline-offset-2 dark:bg-gray-900 dark:text-gray-100 dark:ring-gray-600"
              />
              <p
                id={`${id}-size-help`}
                className={`text-xs ${valid ? "text-gray-600 dark:text-gray-300" : "text-red-700 dark:text-red-300"}`}
              >
                From {min} to {max}. Students left over join the first groups.
              </p>
            </div>
            <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
              <legend className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-200">
                Order
              </legend>
              {(
                [
                  ["random", "Random"],
                  ["byName", "By name"],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className="flex min-h-11 items-center gap-2 text-sm text-gray-800 dark:text-gray-100"
                >
                  <input
                    type="radio"
                    name={`${id}-order`}
                    value={value}
                    checked={order === value}
                    onChange={() => setOrder(value)}
                    className="size-4"
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            {made && (
              <section
                aria-labelledby={`${id}-preview`}
                className="flex flex-col gap-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3
                    id={`${id}-preview`}
                    className="text-sm font-semibold text-gray-900 dark:text-white"
                  >
                    Preview: {sizesLabel(groupSizes(roster.length, n))}
                  </h3>
                  {order === "random" && (
                    <button
                      type="button"
                      onClick={() => setShuffle((k) => k + 1)}
                      className={DIALOG_SECONDARY_CLS}
                    >
                      Shuffle again
                    </button>
                  )}
                </div>
                <ul className="group-fade-in grid max-h-72 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                  {made.groups.map((g) => (
                    <li
                      key={g.id}
                      className="rounded-md p-2 text-sm ring-1 ring-gray-200 dark:ring-gray-700"
                    >
                      <span className="font-medium text-gray-900 dark:text-white">
                        {g.name}:
                      </span>{" "}
                      <span className="text-gray-700 dark:text-gray-200">
                        {membersOf(g.id).join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {hasGroups && (
              <p className="text-sm text-amber-800 dark:text-amber-200">
                This replaces the current groups. Nothing is saved until you
                choose Save groups.
              </p>
            )}
          </>
        )}
        <div className={DIALOG_ACTIONS_CLS}>
          <button
            type="button"
            onClick={onClose}
            className={DIALOG_SECONDARY_CLS}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!made}
            className={DIALOG_PRIMARY_CLS}
            style={DIALOG_PRIMARY_STYLE}
          >
            Apply
          </button>
        </div>
      </form>
    </DialogShell>
  );
}
