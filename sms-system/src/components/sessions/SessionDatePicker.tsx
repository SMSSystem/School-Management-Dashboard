import { MAX_SESSIONS_PER_SAVE } from "@/lib/sessions";
import { formatDateLabel, formatDayLabel } from "@/lib/generalAttendanceLogic";

// "Which sessions" (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, 9.1): the chosen session, always included, and
// the subject's later sessions up to the block's end, so several can move at once. At most six per save (the rules'
// limit); once six are chosen the rest are disabled and the reason is shown.

const label = (iso: string) => `${formatDayLabel(iso)} ${formatDateLabel(iso)}`;

export function SessionDatePicker({
  chosen,
  laterDates,
  selected,
  onToggle,
}: {
  chosen: string;
  laterDates: string[];
  selected: string[];
  onToggle: (date: string) => void;
}) {
  const full = selected.length >= MAX_SESSIONS_PER_SAVE;
  return (
    <fieldset className="space-y-[0.25em]">
      <legend className="font-medium">Which sessions</legend>
      <label
        className="flex min-h-[44px] items-center gap-[0.5em]"
        title="The session you chose is always included"
      >
        <input
          type="checkbox"
          checked
          disabled
          title="The session you chose is always included"
        />
        {label(chosen)}
      </label>
      {laterDates.length > 0 && (
        <div className="max-h-[12em] overflow-y-auto pl-[0.25em]">
          {laterDates.map((date) => {
            const checked = selected.includes(date);
            const title =
              !checked && full
                ? `At most ${MAX_SESSIONS_PER_SAVE} sessions per save`
                : `Also change the session on ${label(date)}`;
            return (
              <label
                key={date}
                className="flex min-h-[44px] items-center gap-[0.5em]"
                title={title}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && full}
                  onChange={() => onToggle(date)}
                  title={title}
                />
                {label(date)}
              </label>
            );
          })}
        </div>
      )}
      {full && laterDates.length > 0 && (
        <p className="text-[0.75em] text-gray-600 dark:text-gray-400">
          At most {MAX_SESSIONS_PER_SAVE} sessions per save. Save these, then
          change the rest.
        </p>
      )}
    </fieldset>
  );
}
