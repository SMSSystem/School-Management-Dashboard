import type { SessionTime } from "@/lib/sessions";
import { FIELD_CLS } from "./fieldStyles";

// A session's time (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 4): a start in 15-minute steps and a
// length of 15 minutes to 8 hours. Required for an added session; for a moved one it is optional, and without it the
// session keeps the original day's times.

export function SessionTimeFields({
  required,
  time,
  onChange,
}: {
  required: boolean;
  time: SessionTime | null;
  onChange: (time: SessionTime | null) => void;
}) {
  const on = required || time !== null;
  const value = time ?? { startTime: "08:00", duration: 60 };
  return (
    <fieldset className="space-y-[0.5em]">
      <legend className="font-medium">Time</legend>
      {!required && (
        <label
          className="flex min-h-[44px] items-center gap-[0.5em]"
          title="Set a start time and length for the moved sessions"
        >
          <input
            type="checkbox"
            checked={on}
            onChange={(e) => onChange(e.target.checked ? value : null)}
            title="Set a start time and length for the moved sessions"
          />
          Set a time (otherwise each keeps its usual times)
        </label>
      )}
      {on && (
        <div className="grid grid-cols-2 gap-[0.75em]">
          <label className="text-[0.875em]">
            Start time
            <input
              type="time"
              step={900}
              required
              value={value.startTime}
              onChange={(e) =>
                onChange({ ...value, startTime: e.target.value })
              }
              className={FIELD_CLS}
              title="Start time, in 15-minute steps"
            />
          </label>
          <label className="text-[0.875em]">
            Length (minutes)
            <input
              type="number"
              min={15}
              max={480}
              step={15}
              required
              value={value.duration}
              onChange={(e) =>
                onChange({ ...value, duration: Number(e.target.value) })
              }
              className={FIELD_CLS}
              title="Length in minutes, from 15 to 480, in steps of 15"
            />
          </label>
        </div>
      )}
    </fieldset>
  );
}
