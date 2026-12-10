import { useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import type { ActiveTimeBlock } from '@/hooks/useInstitutionAcademicCalendar';
import { createTimeBlock } from '@/lib/academicCalendarSave';
import DialogShell from '@/components/DialogShell';
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
} from '@/components/dialogStyles';
import {
  addDuration,
  deriveDuration,
  formatDate,
  validateHolidaysReviewed,
  validateTimeBlock,
  type DurationUnit,
} from '@/lib/academicCalendarLogic';
import { DateInput, Label, SessionDayToggles, TextInput } from './CalendarFields';
import { BlockHolidays } from './HolidayReviewList';
import { useBlockHolidayReview } from './useHolidayReview';
import { todayIso } from '@/lib/isoDate';

// ─── Quick-create ("New Time Block" quick action, §8/§9) ──────────────────────
//
// The fast, repeatable path for spinning up the next cohort once at least
// one time block already exists — distinct from CustomTimeBlockWizard
// (reserved for first-time setup, with its duration/end-date mode toggle),
// per this session's own confirmed decision. Pre-fills name, duration, and
// session days from referenceBlock (activeTimeBlocks[0] — the confirmed
// default-selection rule's own most-recent block), and defaults the start
// date to the day after that block's own end date (or today, whichever is
// later, so a late-created follow-up cohort doesn't get backdated). Every
// field stays editable — "fast" here means not having to re-derive anything
// from scratch, not that fields are locked.
export function QuickTimeBlockModal({
  referenceBlock,
  institutionId,
  onClose,
  onDone,
}: {
  referenceBlock: ActiveTimeBlock;
  institutionId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { user } = useAuth();
  const today = todayIso();
  const dayAfterReference = addDuration(referenceBlock.year.endDate, 1, 'days');
  const referenceDuration = deriveDuration(referenceBlock.year.startDate, referenceBlock.year.endDate);

  const [name, setName] = useState(referenceBlock.year.name);
  const [startDate, setStartDate] = useState(dayAfterReference > today ? dayAfterReference : today);
  const [durationCount, setDurationCount] = useState(String(referenceDuration.count));
  const [durationUnit, setDurationUnit] = useState<DurationUnit>(referenceDuration.unit);
  const [schoolWeekDays, setSchoolWeekDays] = useState<number[]>(referenceBlock.year.schoolWeekDays);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedDurationCount = Number(durationCount);
  const effectiveEndDate =
    startDate && parsedDurationCount > 0 ? addDuration(startDate, parsedDurationCount, durationUnit) : '';
  const { review, ready } = useBlockHolidayReview(startDate, effectiveEndDate);

  async function confirm() {
    if (!user) return;
    const invalid = validateTimeBlock({
      name,
      startDate,
      checkDuration: true,
      parsedDurationCount,
      effectiveEndDate,
      schoolWeekDays,
    });
    const notReviewed = invalid ?? validateHolidaysReviewed(review.holidays);
    if (notReviewed) { setError(notReviewed); return; }

    setSubmitting(true);
    setError(null);
    try {
      await createTimeBlock({
        institutionId,
        uid: user.uid,
        name,
        startDate,
        endDate: effectiveEndDate,
        schoolWeekDays,
        holidays: review.holidays,
      });
      onDone();
    } catch {
      setError('Failed to save. Check your connection and try again.');
      setSubmitting(false);
    }
  }

  // The shared dialog (components/DialogShell.tsx): Escape and the X cancel, except while it saves; focus starts on
  // Name.
  return (
    <DialogShell title="New Time Block" onClose={onClose} busy={submitting}>
        <p className="text-xs text-gray-600 dark:text-gray-400">
          Pre-filled from {referenceBlock.year.name} — adjust anything before creating.
        </p>

        {error && (
          <div role="alert" className="rounded-md bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="flex flex-col gap-3">
          <Label>
            Name
            <TextInput value={name} onChange={setName} maxLength={100} />
          </Label>
          <Label>
            Start date
            <DateInput value={startDate} onChange={setStartDate} />
          </Label>
          <div className="flex items-end gap-2">
            <Label>
              Duration
              <input
                type="number"
                min={1}
                value={durationCount}
                onChange={(e) => setDurationCount(e.target.value)}
                className="w-20 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-sky-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
              />
            </Label>
            <select
              aria-label="Duration unit"
              value={durationUnit}
              onChange={(e) => setDurationUnit(e.target.value as DurationUnit)}
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-sky-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            >
              <option value="days">Days</option>
              <option value="weeks">Weeks</option>
              <option value="months">Months</option>
            </select>
          </div>
          {effectiveEndDate && (
            <p className="text-xs text-gray-600 dark:text-gray-400 -mt-1">Ends {formatDate(effectiveEndDate)}</p>
          )}
          <SessionDayToggles value={schoolWeekDays} onChange={setSchoolWeekDays} />
          <BlockHolidays review={review} ready={ready} startDate={startDate} endDate={effectiveEndDate} />
        </div>

        <div className={DIALOG_ACTIONS_CLS}>
          <button type="button" onClick={onClose} disabled={submitting} className={DIALOG_SECONDARY_CLS}>
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={submitting}
            className={DIALOG_PRIMARY_CLS}
            style={DIALOG_PRIMARY_STYLE}
          >
            {submitting ? 'Creating…' : 'Create'}
          </button>
        </div>
    </DialogShell>
  );
}
