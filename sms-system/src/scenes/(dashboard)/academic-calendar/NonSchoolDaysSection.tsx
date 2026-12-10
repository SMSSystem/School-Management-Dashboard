import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import ConfirmDialog from '@/components/ConfirmDialog';
import { useToast } from '@/lib/ToastContext';
import { REFERENCE_STALE_MS } from '@/lib/queryPolicies';
import type { RefreshScope } from '@/lib/holidayRefresh';
import { planHolidayRefresh } from '@/lib/holidayRefresh';
import {
  HOLIDAY_FILTERS,
  boxingDayHintYears,
  holidayListRows,
  refreshReport,
  type HolidayFilter,
} from '@/lib/holidayManagerLogic';
import {
  addNonSchoolDay,
  deleteNonSchoolDay,
  fetchScopeDays,
  refreshPublicHolidays,
  setNonSchoolDayActive,
  updateNonSchoolDay,
  type StoredNonSchoolDay,
} from '@/lib/nonSchoolDaysSave';
import { NonSchoolDayDialog } from './NonSchoolDayDialog';
import { NonSchoolDayRow } from './NonSchoolDayRow';

// The holiday manager for one year or time block (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md 7.4): every day off of it,
// turned-off ones included, in one list by date with a filter; Add, Edit, Turn off or on, Delete (days an admin added
// only) and Refresh public holidays. The list is one read, cached like the other calendar data; every write
// invalidates `nonSchoolDays`, which refetches it. A spectator sees the list without the actions.

const NOTICE_CLS =
  'rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200';
const HEADER_BUTTON_CLS =
  'inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-sky-700 ring-1 ring-sky-200 hover:bg-sky-50 disabled:opacity-50 dark:text-sky-300 dark:ring-sky-800 dark:hover:bg-sky-950/40';

export function NonSchoolDaysSection({
  institutionId,
  scope,
  mayEdit,
  scopeNoun = 'year',
}: {
  institutionId: string;
  scope: RefreshScope;
  mayEdit: boolean;
  /** What the scope is called in the empty state: a standard year, or a custom-mode time block. */
  scopeNoun?: 'year' | 'block';
}) {
  const { showToast } = useToast();
  const daysQuery = useQuery({
    queryKey: ['nonSchoolDays', institutionId, 'all', scope.academicYearId],
    queryFn: () => fetchScopeDays(institutionId, scope.academicYearId),
    staleTime: REFERENCE_STALE_MS,
  });
  const days = useMemo(() => daysQuery.data ?? [], [daysQuery.data]);

  const [filter, setFilter] = useState<HolidayFilter>('all');
  const [editing, setEditing] = useState<StoredNonSchoolDay | 'new' | null>(null);
  const [deleting, setDeleting] = useState<StoredNonSchoolDay | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [report, setReport] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const rows = holidayListRows(days, filter);
  // Shown while Refresh would change something: a school set up before holidays could move to Monday. No extra read.
  const pending = useMemo(() => planHolidayRefresh(scope, days), [scope, days]);
  const showRefreshNotice = mayEdit && days.length > 0 && (pending.add.length > 0 || pending.turnOff.length > 0);
  const hintYears = boxingDayHintYears(scope.startDate, scope.endDate);

  async function run(id: string, action: () => Promise<void>, done: string) {
    setBusyId(id);
    setActionError(null);
    try {
      await action();
      showToast({ message: done, variant: 'success' });
    } catch {
      setActionError('Could not save. Check your connection and try again.');
    } finally {
      setBusyId(null);
    }
  }

  async function refresh() {
    setRefreshing(true);
    setActionError(null);
    try {
      const plan = await refreshPublicHolidays(institutionId, scope, days);
      setReport(refreshReport(plan));
      showToast({ message: 'Public holidays refreshed.', variant: 'success' });
    } catch {
      setActionError('Could not refresh public holidays. Check your connection and try again.');
    } finally {
      setRefreshing(false);
    }
  }

  async function saveDialog(input: Parameters<typeof addNonSchoolDay>[2], asPublicHoliday: boolean) {
    if (editing === 'new') await addNonSchoolDay(institutionId, scope.academicYearId, input, asPublicHoliday);
    else if (editing) await updateNonSchoolDay(editing, input);
    setEditing(null);
    showToast({ message: 'Day off saved.', variant: 'success' });
  }

  return (
    <section aria-labelledby="nsd-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="nsd-heading" className="text-sm font-semibold text-gray-700 dark:text-gray-200">
          Holidays and days off
        </h2>
        <div className="flex flex-wrap gap-2">
          {mayEdit && (
            <button id="tour-academic-calendar-nsd-add" type="button" onClick={() => setEditing('new')} className={HEADER_BUTTON_CLS}>
              Add a day off
            </button>
          )}
          {mayEdit && (
            <button
              id="tour-academic-calendar-nsd-refresh"
              type="button"
              onClick={refresh}
              // Only once the list has loaded: from an empty list after a failed read, Refresh would add every holiday
              // again beside the ones already stored.
              disabled={refreshing || !daysQuery.isSuccess}
              className={HEADER_BUTTON_CLS}
            >
              {refreshing ? 'Refreshing…' : 'Refresh public holidays'}
            </button>
          )}
        </div>
      </div>

      {showRefreshNotice && (
        <p role="status" className={NOTICE_CLS}>
          Public holidays can now move to Monday when they fall on a weekend. Refresh public holidays to add any that
          are missing.
        </p>
      )}
      {report && (
        <p role="status" className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-900 dark:bg-green-900/20 dark:text-green-200">
          {report}
        </p>
      )}
      {hintYears.map((y) => (
        <p key={y} className={NOTICE_CLS}>
          Boxing Day falls on a Sunday in {y}. If the Minister appoints Monday 27 December, add it here.
        </p>
      ))}
      {actionError && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {actionError}
        </p>
      )}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
        {HOLIDAY_FILTERS.map((f) => (
          <button
            key={f.value}
            id={`tour-academic-calendar-nsd-filter-${f.value}`}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={`min-h-11 rounded-full border px-4 text-sm ${filter === f.value ? 'border-sky-700 bg-sky-700 text-white' : 'border-gray-300 text-gray-700 dark:border-gray-600 dark:text-gray-200'}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {daysQuery.isPending ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading days off">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-md bg-gray-200 motion-reduce:animate-none dark:bg-gray-800" />
          ))}
        </div>
      ) : daysQuery.isError ? (
        <div role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          Could not load the days off.{' '}
          <button type="button" onClick={() => daysQuery.refetch()} className="min-h-11 font-medium underline">
            Try again
          </button>
        </div>
      ) : days.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {mayEdit ? `No days off yet. Refresh public holidays to add this ${scopeNoun}'s.` : 'No days off yet.'}
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-gray-400">None of this kind.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((n) => (
            <NonSchoolDayRow
              key={n.id}
              day={n}
              mayEdit={mayEdit}
              busy={busyId === n.id}
              onEdit={() => setEditing(n)}
              onToggle={() =>
                run(n.id, () => setNonSchoolDayActive(n, !n.isActive), n.isActive ? `${n.reason} turned off.` : `${n.reason} turned on.`)
              }
              onDelete={() => setDeleting(n)}
            />
          ))}
        </ul>
      )}

      {editing && (
        <NonSchoolDayDialog day={editing === 'new' ? undefined : editing} onSave={saveDialog} onClose={() => setEditing(null)} />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.reason}?`}
          message="The day becomes a school day again. This can't be undone; add the day again if you need it back."
          confirmLabel="Delete"
          tone="danger"
          busy={busyId === deleting.id}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            const day = deleting;
            void run(day.id, () => deleteNonSchoolDay(day), `${day.reason} deleted.`).then(() => setDeleting(null));
          }}
        />
      )}
    </section>
  );
}
