import { CalendarClock, CalendarX } from "lucide-react";
import FillColumnButton from "@/components/attendance/FillColumnButton";
import { PostponedText } from "@/components/sessions/TbdText";
import type { AttendanceState } from "@/lib/attendanceStates";
import { formatDateLabel, formatDayLabel } from "@/lib/generalAttendanceLogic";
import type { RegisterColumn, SessionRef } from "@/lib/sessions";
import { isOverdueDate } from "@/lib/subjectAttendanceLogic";

// One date column's header on the subject register (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 7 and
// 9.2). A session shows "Moved from 1 Dec" or "Added", the Overdue tag and Fill; a postponed or cancelled date is
// muted, with an icon and words (never colour alone) and no Overdue tag. Change session shows where the person may
// change sessions and no register is saved for that date (SC19, SC23).

const CHANGE_BTN_CLS =
  "mt-1 inline-flex min-h-[44px] items-center rounded border border-gray-300 px-2 text-[11px] font-normal text-gray-700 hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700";

function ChangeButton({
  column,
  onChange,
}: {
  column: RegisterColumn;
  onChange: (ref: SessionRef) => void;
}) {
  const title = `Change the session on ${formatDateLabel(column.date)}`;
  return (
    <div>
      <button
        type="button"
        className={CHANGE_BTN_CLS}
        onClick={() => onChange({ date: column.date, change: column.change })}
        aria-label={title}
        title={title}
      >
        Change session
      </button>
    </div>
  );
}

type HeaderProps = {
  column: RegisterColumn;
  today: string;
  savedDates: Set<string>;
  viewOnly: boolean;
  fillOpen: boolean;
  onToggleFill: () => void;
  onFillPick: (state: AttendanceState) => void;
  onCloseFill: () => void;
  onChangeSession?: (ref: SessionRef) => void;
};

/** A postponed or cancelled date: muted, with an icon and words, never tagged Overdue. */
function AwayHeader({
  column,
  saved,
  onChange,
}: {
  column: Extract<RegisterColumn, { kind: "away" }>;
  saved: boolean;
  onChange?: (ref: SessionRef) => void;
}) {
  const postponed = column.change.kind === "postponed";
  const Icon = postponed ? CalendarClock : CalendarX;
  const movedTo = column.change.newDate
    ? formatDateLabel(column.change.newDate)
    : null;
  return (
    <th className="bg-gray-100 px-3 py-2 text-center text-xs font-medium text-gray-600 dark:bg-gray-800/60 dark:text-gray-400">
      <div>{formatDayLabel(column.date)}</div>
      <div className="font-normal line-through decoration-1">
        {formatDateLabel(column.date)}
      </div>
      <div className="mt-1 flex items-center justify-center gap-1 font-normal">
        <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        <span>
          {postponed ? <PostponedText movedTo={movedTo} /> : "Cancelled"}
        </span>
      </div>
      {saved && !column.shared && (
        <div className="mt-1 font-normal italic">
          Saved after this session was changed
        </div>
      )}
      {onChange && <ChangeButton column={column} onChange={onChange} />}
    </th>
  );
}

/** Where a moved or added session came from. */
function OriginLine({
  column,
}: {
  column: Extract<RegisterColumn, { kind: "session" }>;
}) {
  const from =
    column.origin === "moved" ? column.change?.originalDate : undefined;
  if (from)
    return (
      <div className="font-normal text-gray-600 dark:text-gray-400">
        Moved from {formatDateLabel(from)}
      </div>
    );
  if (column.origin === "added")
    return (
      <div className="font-normal text-gray-600 dark:text-gray-400">Added</div>
    );
  return null;
}

export function RegisterColumnHeader(props: HeaderProps) {
  const { column, today, savedDates, viewOnly, onChangeSession } = props;
  const { date } = column;
  const saved = savedDates.has(date);
  const canChange = !!onChangeSession && !saved;
  const onChange = canChange ? onChangeSession : undefined;
  if (column.kind === "away")
    return <AwayHeader column={column} saved={saved} onChange={onChange} />;
  return (
    <th className="px-3 py-2 text-center text-xs font-medium text-gray-700 dark:text-gray-200">
      <div>{formatDayLabel(date)}</div>
      <div className="font-normal">{formatDateLabel(date)}</div>
      <OriginLine column={column} />
      {isOverdueDate(date, today, savedDates) && (
        <div className="mt-1">
          <span className="rounded bg-orange-100 px-1 text-[10px] text-orange-700 dark:bg-orange-900/30 dark:text-orange-400">
            Overdue
          </span>
        </div>
      )}
      {!viewOnly && date <= today && (
        <div className="mt-1">
          <FillColumnButton
            open={props.fillOpen}
            onToggle={props.onToggleFill}
            onPick={props.onFillPick}
            onClose={props.onCloseFill}
            description={`cells for ${formatDateLabel(date)}`}
          />
        </div>
      )}
      {onChange && <ChangeButton column={column} onChange={onChange} />}
    </th>
  );
}
