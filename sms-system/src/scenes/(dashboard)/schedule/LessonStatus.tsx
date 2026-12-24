import { CalendarClock, CalendarPlus, CalendarX } from "lucide-react";
import { PostponedText } from "@/components/sessions/TbdText";
import { formatDateLabel } from "@/lib/generalAttendanceLogic";
import type { CellStatus } from "@/lib/schedule/weekSchedule";

// A session change on a lesson card (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, sections 7 and 9.2): a
// postponed or cancelled lesson stays in its place, muted, with its status and the teacher's reason on one line; a
// moved or added one says where it came from. An icon and words, never colour alone.

/** The lines under the subject: the status with its icon, and for a lesson taken away, the reason. */
export function LessonStatus({ status }: { status: CellStatus | null }) {
  if (!status) return null;
  const { change } = status;
  if (status.kind !== "away") {
    const Icon = status.kind === "added" ? CalendarPlus : CalendarClock;
    return (
      <div className="mt-0.5 flex items-center gap-1 text-xs font-medium">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {status.kind === "added"
          ? "Added"
          : `Moved from ${formatDateLabel(change.originalDate ?? "")}`}
      </div>
    );
  }
  const cancelled = change.kind === "cancelled";
  const Icon = cancelled ? CalendarX : CalendarClock;
  return (
    <>
      <div className="mt-0.5 flex items-center gap-1 text-xs font-medium">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          {cancelled ? (
            "Cancelled"
          ) : (
            <PostponedText
              movedTo={change.newDate ? formatDateLabel(change.newDate) : null}
            />
          )}
        </span>
      </div>
      {change.reason && (
        <p className="mt-0.5 truncate text-xs italic" title={change.reason}>
          {change.reason}
        </p>
      )}
    </>
  );
}
