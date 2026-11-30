import { useState } from 'react';
import type { ActiveTimeBlock } from '@/hooks/useInstitutionAcademicCalendar';
import { findAttendanceOnRemovedDays, updateSessionDays } from '@/lib/academicCalendarSave';
import { ALL_WEEK_DAYS, computeRemovedDays } from '@/lib/academicCalendarLogic';
import DialogShell from '@/components/DialogShell';
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
} from '@/components/dialogStyles';
import { SessionDayToggles } from './CalendarFields';

// ─── Edit Time Block — session days only ───────────────────────────────────────
//
// EDIT_TIME_BLOCK_SCHOOL_WEEK_DAYS_REMEDIATION_PLAN.md, rollout item 3: the
// final piece — a guard-clean save now actually persists via updateDoc and
// invalidates the shared academicYears cache, instead of showing a "not
// wired up yet" notice (items 1-2 built the shell and the real,
// already-live attendance-conflict guard first, specifically so this
// destructive write path was never live unguarded even momentarily).
// Narrowly scoped to schoolWeekDays only (§2 of that plan) — not a general
// "edit name/dates" affordance.
export function EditTimeBlockDaysModal({
  block,
  institutionId,
  onClose,
  onDone,
}: {
  block: ActiveTimeBlock;
  institutionId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [schoolWeekDays, setSchoolWeekDays] = useState<number[]>(block.year.schoolWeekDays);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (schoolWeekDays.length === 0) { setError('Select at least one session day.'); return; }
    setError(null);

    const removed = computeRemovedDays(block.year.schoolWeekDays, schoolWeekDays);
    if (removed.length > 0) {
      setChecking(true);
      let conflict: { day: number; exampleDate: string } | null;
      try {
        conflict = await findAttendanceOnRemovedDays(institutionId, block.year.id, removed);
      } catch {
        setChecking(false);
        setError('Failed to check existing attendance. Check your connection and try again.');
        return;
      }
      setChecking(false);
      if (conflict) {
        const label = ALL_WEEK_DAYS.find((d) => d.value === conflict.day)?.label ?? String(conflict.day);
        setError(
          `Can't remove ${label} — attendance already exists for that day ` +
          `(e.g. ${conflict.exampleDate}). Only days with no recorded ` +
          `attendance can be removed.`,
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      await updateSessionDays(institutionId, block.year.id, schoolWeekDays);
      onDone();
    } catch {
      setError('Failed to save. Check your connection and try again.');
      setSubmitting(false);
    }
  }

  // The shared dialog (components/DialogShell.tsx): Escape and the X cancel, except while it checks or saves.
  const busy = checking || submitting;
  return (
    <DialogShell title="Edit Session Days" onClose={onClose} busy={busy}>
        <p className="text-xs text-gray-600 dark:text-gray-400">{block.year.name}</p>

        {error && (
          <div role="alert" className="rounded-md bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <SessionDayToggles value={schoolWeekDays} onChange={setSchoolWeekDays} />

        <div className={DIALOG_ACTIONS_CLS}>
          <button type="button" onClick={onClose} disabled={busy} className={DIALOG_SECONDARY_CLS}>
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className={DIALOG_PRIMARY_CLS}
            style={DIALOG_PRIMARY_STYLE}
          >
            {checking ? 'Checking…' : submitting ? 'Saving…' : 'Save'}
          </button>
        </div>
    </DialogShell>
  );
}
