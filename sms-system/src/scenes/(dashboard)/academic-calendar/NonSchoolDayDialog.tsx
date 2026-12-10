import { useState } from "react";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from "@/components/dialogStyles";
import { validateNewNonSchoolDay } from "@/lib/academicCalendarLogic";
import type { DayOffInput, StoredNonSchoolDay } from "@/lib/nonSchoolDaysSave";
import { DateInput, Label, TextInput } from "./CalendarFields";

// The holiday manager's Add and Edit form (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md 7.4). Adding asks whether
// the day is a public holiday (one the Minister appointed in the Gazette) or a school closure. A holiday from the rules
// stays one day: only its date and name change.

const EMPTY: DayOffInput = {
  type: "single",
  date: "",
  startDate: "",
  endDate: "",
  reason: "",
};

const inputOf = (d: StoredNonSchoolDay): DayOffInput => ({
  type: d.type,
  date: d.date ?? "",
  startDate: d.startDate ?? "",
  endDate: d.endDate ?? "",
  reason: d.reason,
});

export function NonSchoolDayDialog({
  day,
  onSave,
  onClose,
}: {
  /** The day being edited; none when adding. */
  day?: StoredNonSchoolDay;
  onSave: (input: DayOffInput, asPublicHoliday: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const [value, setValue] = useState<DayOffInput>(day ? inputOf(day) : EMPTY);
  const [asPublicHoliday, setAsPublicHoliday] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fromRules = !!day?.holidayKey;

  async function save() {
    const invalid = validateNewNonSchoolDay(value);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave(value, asPublicHoliday);
    } catch {
      setError("Could not save. Check your connection and try again.");
    } finally {
      // Also after a save cancelled at the register warning, which leaves this form open.
      setSaving(false);
    }
  }

  return (
    <DialogShell
      title={day ? `Edit ${day.reason}` : "Add a day off"}
      onClose={onClose}
      busy={saving}
    >
      {fromRules && (
        <p className={DIALOG_TEXT_CLS}>
          This holiday comes from the law. Once edited, Refresh public holidays
          leaves it as you set it.
        </p>
      )}

      {!day && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-200">
            What kind of day off?
          </legend>
          <label className="flex min-h-11 items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
            <input
              type="radio"
              name="nsd-kind"
              checked={!asPublicHoliday}
              onChange={() => setAsPublicHoliday(false)}
            />
            School closure (sports day, staff day, a break)
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
            <input
              id="tour-academic-calendar-nsd-new-public"
              type="radio"
              name="nsd-kind"
              checked={asPublicHoliday}
              onChange={() => setAsPublicHoliday(true)}
            />
            Public holiday appointed in the Gazette
          </label>
        </fieldset>
      )}

      {!fromRules && (
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Single date or date range"
        >
          {(["single", "range"] as const).map((t) => (
            <button
              key={t}
              id={`tour-academic-calendar-nsd-new-type-${t}`}
              type="button"
              aria-pressed={value.type === t}
              onClick={() => setValue((prev) => ({ ...prev, type: t }))}
              className={`min-h-11 rounded-full border px-4 text-sm ${value.type === t ? "border-sky-700 bg-sky-700 text-white" : "border-gray-300 text-gray-700 dark:border-gray-600 dark:text-gray-200"}`}
            >
              {t === "single" ? "Single date" : "Date range"}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {value.type === "single" || fromRules ? (
          <Label>
            Date
            <DateInput
              id="tour-academic-calendar-nsd-new-date"
              value={value.date}
              onChange={(v) => setValue((p) => ({ ...p, date: v }))}
            />
          </Label>
        ) : (
          <>
            <Label>
              Start
              <DateInput
                id="tour-academic-calendar-nsd-new-start"
                value={value.startDate}
                onChange={(v) => setValue((p) => ({ ...p, startDate: v }))}
              />
            </Label>
            <Label>
              End
              <DateInput
                id="tour-academic-calendar-nsd-new-end"
                value={value.endDate}
                min={value.startDate || undefined}
                onChange={(v) => setValue((p) => ({ ...p, endDate: v }))}
              />
            </Label>
          </>
        )}
        <Label>
          Name (up to 100 characters)
          <TextInput
            id="tour-academic-calendar-nsd-new-reason"
            value={value.reason}
            onChange={(v) =>
              setValue((p) => ({ ...p, reason: v.slice(0, 100) }))
            }
            placeholder="e.g. School sports day"
            maxLength={100}
          />
        </Label>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <div className={DIALOG_ACTIONS_CLS}>
        <button
          id="tour-academic-calendar-nsd-new-cancel"
          type="button"
          onClick={onClose}
          disabled={saving}
          className={DIALOG_SECONDARY_CLS}
        >
          Cancel
        </button>
        <button
          id="tour-academic-calendar-nsd-new-save"
          type="button"
          onClick={save}
          disabled={saving}
          className={DIALOG_PRIMARY_CLS}
          style={DIALOG_PRIMARY_STYLE}
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </DialogShell>
  );
}
