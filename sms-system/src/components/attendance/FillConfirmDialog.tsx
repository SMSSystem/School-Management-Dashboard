import {
  ATTENDANCE_STATE_LABELS,
  type AttendanceState,
} from "@/lib/attendanceStates";
import type { FillMode } from "@/lib/attendanceMissing";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from "@/components/dialogStyles";

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

// Confirms a bulk fill before it touches the draft. "Fill N" marks only the students with no state yet; when some
// are marked with another state (a column filled before, or marked by hand), "Overwrite N" changes them too.
// Students who already have the chosen state are never counted or touched. A column with nothing to change says
// so, and offers only Cancel, so Fill never does nothing in silence.
const FillConfirmDialog = ({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: {
    description: string;
    state: AttendanceState;
    emptyCount: number;
    markedCount: number;
    excusedCount: number;
  } | null;
  onCancel: () => void;
  onConfirm: (mode: FillMode) => void;
}) => {
  if (!pending) return null;
  const { description, state, emptyCount, markedCount, excusedCount } = pending;
  const label = ATTENDANCE_STATE_LABELS[state];
  const total = emptyCount + markedCount;
  const message =
    emptyCount > 0
      ? `Mark ${plural(emptyCount, "empty student", "empty students")} on ${description} as "${label}"?` +
        (markedCount > 0
          ? ` ${plural(markedCount, "student", "students")} marked differently will stay as they are, unless you overwrite them.`
          : "")
      : markedCount > 0
        ? `Every student on ${description} is already marked. Change the ${plural(markedCount, "student", "students")} not marked "${label}" to "${label}"?`
        : `Every student on ${description} is already marked "${label}". There is nothing to change.`;
  // The shared dialog (components/DialogShell.tsx): Escape and the X cancel; Cancel, first, gets the focus.
  return (
    <DialogShell title="Confirm Fill" onClose={onCancel}>
      <p className={DIALOG_TEXT_CLS}>{message}</p>
      {excusedCount > 0 && (
        <p className="text-[0.75em] text-gray-600 dark:text-gray-400">
          Overwriting replaces{" "}
          {plural(excusedCount, "Excused mark", "Excused marks")} and{" "}
          {excusedCount === 1 ? "its reason" : "their reasons"}.
        </p>
      )}
      <div className={DIALOG_ACTIONS_CLS}>
        <button
          type="button"
          onClick={onCancel}
          className={DIALOG_SECONDARY_CLS}
        >
          Cancel
        </button>
        {markedCount > 0 &&
          (emptyCount > 0 ? (
            // A second choice next to Fill: quieter, in amber, because it changes marks someone already made.
            <button
              type="button"
              onClick={() => onConfirm("all")}
              className={`${DIALOG_SECONDARY_CLS} ring-amber-500 text-amber-800 hover:bg-amber-50 dark:ring-amber-500 dark:text-amber-200 dark:hover:bg-amber-900/30`}
            >
              Overwrite {total}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onConfirm("all")}
              className={DIALOG_PRIMARY_CLS}
              style={DIALOG_PRIMARY_STYLE}
            >
              Overwrite {total}
            </button>
          ))}
        {emptyCount > 0 && (
          <button
            type="button"
            onClick={() => onConfirm("empty")}
            className={DIALOG_PRIMARY_CLS}
            style={DIALOG_PRIMARY_STYLE}
          >
            Fill {emptyCount}
          </button>
        )}
      </div>
    </DialogShell>
  );
};

export default FillConfirmDialog;
