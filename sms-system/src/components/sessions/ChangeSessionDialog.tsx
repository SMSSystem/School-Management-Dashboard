import { useId } from "react";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from "@/components/dialogStyles";
import { useDeviceOnline } from "@/hooks/useDeviceOnline";
import { formatDateLabel, formatDayLabel } from "@/lib/generalAttendanceLogic";
import { latestSessionDate } from "@/lib/sessions";
import { FIELD_CLS } from "./fieldStyles";
import { SessionDatePicker } from "./SessionDatePicker";
import { SessionTimeFields } from "./SessionTimeFields";
import { ActionChoices, DialogMessages, ReasonField } from "./DialogParts";
import {
  useChangeSessionForm,
  type ChangeSessionContext,
  type ChangeSessionTarget,
} from "./useChangeSessionForm";

// The Change session dialog (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, 9.1): which sessions, what happens to
// them, and a reason the class can see. Also Add a session, with a date and a time. Loaded with import() only when
// opened. Session changes need a connection (SC9): offline, it says so and Save is disabled.

const label = (iso: string) => `${formatDayLabel(iso)} ${formatDateLabel(iso)}`;

export default function ChangeSessionDialog({
  ctx,
  target,
  onClose,
  onSaved,
}: {
  ctx: ChangeSessionContext;
  target: ChangeSessionTarget;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const online = useDeviceOnline();
  const form = useChangeSessionForm(ctx, target, online, onSaved);
  const describedBy = useId();
  const adding = target.kind === "add";
  const latest = latestSessionDate(ctx.calendar.termEnd, ctx.calendarMode);
  const dateField = (
    value: string,
    onChange: (v: string) => void,
    name: string,
  ) => (
    <input
      type="date"
      required
      min={ctx.calendar.termStart}
      max={latest}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={FIELD_CLS}
      title={name}
    />
  );
  return (
    <DialogShell
      title={adding ? "Add a session" : "Change session"}
      onClose={onClose}
      busy={form.saving}
      describedBy={describedBy}
    >
      <p id={describedBy} className={DIALOG_TEXT_CLS}>
        {ctx.subject.name} with {ctx.className}
        {form.ref ? `, ${label(form.ref.date)}` : ""}.
      </p>

      {form.ref && !form.change && (
        <SessionDatePicker
          chosen={form.ref.date}
          laterDates={form.laterDates}
          selected={form.selected}
          onToggle={form.toggle}
        />
      )}

      {adding ? (
        <label className="block text-[0.875em]">
          Date
          {dateField(
            form.addDate,
            form.setAddDate,
            "The date of the added session",
          )}
        </label>
      ) : (
        <ActionChoices
          choices={form.choices}
          action={form.action}
          onChange={form.setAction}
        />
      )}

      {!adding && form.action === "move" && (
        <div className="space-y-[0.5em]">
          {form.selected.map((date) => (
            <label key={date} className="block text-[0.875em]">
              New date for {label(date)}
              {dateField(
                form.newDates[date] ?? "",
                (v) => form.setNewDate(date, v),
                `The new date for the session on ${label(date)}`,
              )}
            </label>
          ))}
        </div>
      )}

      {(adding || form.action === "move") && (
        <SessionTimeFields
          required={adding}
          time={form.time}
          onChange={form.setTime}
        />
      )}

      {(adding || form.action !== "undo") && (
        <ReasonField reason={form.reason} onChange={form.setReason} />
      )}

      <DialogMessages
        warnings={form.warnings}
        online={online}
        error={form.error}
      />

      <div className={DIALOG_ACTIONS_CLS}>
        <button
          type="button"
          onClick={onClose}
          disabled={form.saving}
          className={DIALOG_SECONDARY_CLS}
          title="Close without saving"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void form.save()}
          disabled={!online || form.saving}
          className={DIALOG_PRIMARY_CLS}
          style={DIALOG_PRIMARY_STYLE}
          title={online ? "Save the change" : "Saving needs a connection"}
        >
          {form.saving ? "Saving…" : "Save"}
        </button>
      </div>
    </DialogShell>
  );
}
