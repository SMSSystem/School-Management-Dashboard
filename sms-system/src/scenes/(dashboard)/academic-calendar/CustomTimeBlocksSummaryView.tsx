import { useState } from 'react';
import { Pencil } from 'lucide-react';
import type { ActiveTimeBlock } from '@/hooks/useInstitutionAcademicCalendar';
import { formatDate } from '@/lib/academicCalendarLogic';
import DialogShell from '@/components/DialogShell';
import type { DateRange } from '@/lib/blockDates';
import { datesDiffer } from '@/lib/blockDates';
import { NonSchoolDaysSection } from './NonSchoolDaysSection';
import { DatesDifferNotice } from './DatesDifferNotice';
import { EditBlockDatesDialog } from './EditBlockDatesDialog';
import { SessionChangesButton } from './SessionChangesButton';

// ─── Custom Time Blocks Summary (post-item-4/5 routing fix) ───────────────────
//
// activeYear/draftYear stay permanently null for calendarMode === 'custom'
// institutions (§3.1's deliberate singular/plural split) — without a
// dedicated branch, AcademicCalendarPage's existing "no active year and no
// draft → show the create wizard" check would be true forever, even after a
// time block already exists. Shows a read-only list of every active block,
// plus the quick-create trigger above. Per-block editing is limited to
// session days (EditTimeBlockDaysModal, above) and the block's days off:
// Days off opens the year's holiday manager for that block in a dialog
// (PUBLIC_HOLIDAYS_SPEC.md 7.3), read-only for a spectator. Edit dates moves the
// block's year and term together, and "Dates differ" shows when the two disagree
// (SESSION_CHANGES_SPEC.md section 6; institution admins only, SC25). Session changes opens the block's list
// (section 7): institution admins may delete leftovers there, a spectator only reads, a super admin doesn't see it.
export function CustomTimeBlocksSummaryView({
  blocks,
  institutionId,
  mayEdit,
  onCreateAnother,
  onEditBlock,
  mayEditDates = false,
  sessionList = 'none',
}: {
  blocks: ActiveTimeBlock[];
  /** The school whose days off Days off shows; '*' (a super admin across schools) shows no Days off. */
  institutionId: string | null;
  mayEdit: boolean;
  // Omitted for a read-only role: the buttons below are then not rendered.
  onCreateAnother?: () => void;
  onEditBlock?: (block: ActiveTimeBlock) => void;
  /** Institution admins only (SC25): Edit dates, and Make them match with the chosen range. */
  mayEditDates?: boolean;
  /** The block's Session changes list: 'manage' for institution admins, 'read' for a spectator (SC25). */
  sessionList?: 'manage' | 'read' | 'none';
}) {
  const [daysOffBlock, setDaysOffBlock] = useState<ActiveTimeBlock | null>(null);
  // The block whose Edit dates is open, and the range Make them match chose.
  const [editingDates, setEditingDates] = useState<{ block: ActiveTimeBlock; initial?: DateRange } | null>(null);
  const showDaysOff = !!institutionId && institutionId !== '*';
  const onEditDates =
    mayEditDates && showDaysOff
      ? (block: ActiveTimeBlock, initial?: DateRange) => setEditingDates({ block, initial })
      : undefined;
  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Time Blocks</h1>
        {onCreateAnother && (
          <button
            type="button"
            onClick={onCreateAnother}
            className="rounded-md bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
          >
            + New Time Block
          </button>
        )}
      </div>
      <div className="flex flex-col gap-3 max-w-2xl">
        {blocks.map((b) => (
          <div
            key={b.term.id}
            className="bg-white dark:bg-gray-950 rounded-lg border border-gray-200 dark:border-gray-800 p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{b.year.name}</p>
              {onEditBlock && (
                <button
                  type="button"
                  onClick={() => onEditBlock(b)}
                  title="Edit session days"
                  aria-label="Edit session days"
                  className="shrink-0 text-gray-400 hover:text-gray-700 dark:text-gray-500 dark:hover:text-gray-200"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {formatDate(b.term.startDate)} → {formatDate(b.term.endDate)}
            </p>
            {datesDiffer(b) && (
              <DatesDifferNotice
                year={b.year}
                term={b.term}
                onMatch={onEditDates ? (range) => onEditDates(b, range) : undefined}
              />
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              {onEditDates && (
                <button
                  type="button"
                  onClick={() => onEditDates(b)}
                  title={`Edit the dates of ${b.year.name}`}
                  aria-label={`Edit dates of ${b.year.name}`}
                  className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-sky-700 ring-1 ring-sky-200 hover:bg-sky-50 dark:text-sky-300 dark:ring-sky-800 dark:hover:bg-sky-950/40"
                >
                  Edit dates
                </button>
              )}
              {showDaysOff && (
                <button
                  type="button"
                  onClick={() => setDaysOffBlock(b)}
                  aria-label={`Days off for ${b.year.name}`}
                  title={`Days off for ${b.year.name}`}
                  className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-sky-700 ring-1 ring-sky-200 hover:bg-sky-50 dark:text-sky-300 dark:ring-sky-800 dark:hover:bg-sky-950/40"
                >
                  Days off
                </button>
              )}
              {showDaysOff && sessionList !== 'none' && (
                <SessionChangesButton
                  institutionId={institutionId}
                  termId={b.term.id}
                  blockName={b.year.name}
                  mayDelete={sessionList === 'manage'}
                />
              )}
            </div>
          </div>
        ))}
      </div>
      {editingDates && onEditDates && institutionId && (
        <EditBlockDatesDialog
          block={editingDates.block}
          initial={editingDates.initial}
          institutionId={institutionId}
          onClose={() => setEditingDates(null)}
        />
      )}
      {daysOffBlock && showDaysOff && (
        <DialogShell title={`Days off: ${daysOffBlock.year.name}`} onClose={() => setDaysOffBlock(null)} wide>
          <NonSchoolDaysSection
            institutionId={institutionId}
            scope={{
              academicYearId: daysOffBlock.year.id,
              startDate: daysOffBlock.year.startDate,
              endDate: daysOffBlock.year.endDate,
            }}
            mayEdit={mayEdit}
            scopeNoun="block"
          />
        </DialogShell>
      )}
    </div>
  );
}
