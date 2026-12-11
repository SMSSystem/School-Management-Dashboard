import { DayOffIcon } from "@/components/DayOffIcon";
import { formatDateLabel, formatDayLabel } from "@/lib/generalAttendanceLogic";
import { nonSchoolLabel, type NonSchoolRange } from "@/lib/nonSchoolDays";

// The line above the subject register for each lesson a day off takes away this week, so a missing date is
// explained rather than silently left out (PUBLIC_HOLIDAYS_SPEC.md 8, V-3): "No lesson on Mon May 25. Public
// holiday: National Labour Day (observed)."
export function DayOffSessionsNote({ sessions }: { sessions: { date: string; range: NonSchoolRange }[] }) {
  if (sessions.length === 0) return null;
  return (
    <ul className="mb-3 space-y-1 text-sm text-gray-700 dark:text-gray-300">
      {sessions.map(({ date, range }) => (
        <li key={date} className="flex items-start gap-2">
          <DayOffIcon kind={range.kind} className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            No lesson on {formatDayLabel(date)} {formatDateLabel(date)}. {nonSchoolLabel(range)}.
          </span>
        </li>
      ))}
    </ul>
  );
}
