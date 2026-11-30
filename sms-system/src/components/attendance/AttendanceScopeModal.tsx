import { lazy, Suspense, useEffect, useId, useState } from 'react';
import DialogShell from '@/components/DialogShell';
import { DIALOG_PRIMARY_CLS, DIALOG_PRIMARY_STYLE, DIALOG_SECONDARY_CLS } from '@/components/dialogStyles';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db, GeneralAttendanceDocument } from '@/lib/firebase';
import { useInstitutionAcademicCalendar } from '@/hooks/useInstitutionAcademicCalendar';
import { useAuth } from '@/lib/AuthContext';
import { institutionCollection } from '@/lib/paths';
import { USE_MOCK } from '@/lib/data';
import { useInstitutionClasses } from '@/hooks/useInstitutionClasses';
import type { AttendancePDFData } from '@/components/attendance/AttendancePDF';

// The download link carries the PDF engine (@react-pdf/renderer, roughly 1.5 MB), so it is
// loaded only once a PDF has been generated. This modal itself stays in the attendance page.
const AttendancePDFDownload = lazy(() => import('@/components/attendance/AttendancePDFDownload'));

type Session = 'AM' | 'PM';
type AttendanceState = 'P' | 'A' | 'L' | 'S' | 'E' | 'B';
type Scope = 'week' | 'term' | 'summary';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Pre-select a class when opened from the register page. */
  defaultClassId?: string;
}

function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function getMondayOfCurrentWeek(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  return toISO(monday);
}

function formatRangeLabel(start: string, end: string): string {
  const fmt = (iso: string) =>
    new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  return `${fmt(start)} – ${fmt(end)}`;
}

const SCOPE_LABELS: Record<Scope, string> = {
  week: 'Current week',
  term: 'Full term',
  summary: 'Summary',
};

export function AttendanceScopeModal({ open, onClose, defaultClassId }: Props) {
  const { institutionId, institution } = useAuth();
  const { activeTerm, activeTimeBlocks, loading: calLoading, timedOut: calTimedOut } = useInstitutionAcademicCalendar();
  const isCustomMode = institution?.calendarMode === 'custom';

  const { data: classes = [] } = useInstitutionClasses();
  const fieldId = useId();
  const [selectedClassId, setSelectedClassId] = useState(defaultClassId ?? '');
  // Time Block selector (§3.2, custom-mode only). No persistence — this is a
  // one-shot per-open modal, not a page-level filter. Re-derived (not reset
  // to a fixed value) on open so it defaults to whichever block the caller's
  // defaultClassId already belongs to, per §3.2's explicit instruction.
  const [selectedBlockTermId, setSelectedBlockTermId] = useState('');
  const [scope, setScope] = useState<Scope>('term');
  const [sessions, setSessions] = useState<Session[]>(['AM', 'PM']);
  const [generating, setGenerating] = useState(false);
  const [pdfData, setPdfData] = useState<AttendancePDFData | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reset on open
  useEffect(() => {
    if (!open) return;
    setSelectedClassId(defaultClassId ?? '');
    setSelectedBlockTermId('');
    setScope('term');
    setSessions(['AM', 'PM']);
    setPdfData(null);
    setError(null);
  }, [open, defaultClassId]);

  const defaultClass = defaultClassId ? classes.find((c) => c.id === defaultClassId) : undefined;
  const blockValid = activeTimeBlocks.some((b) => b.term.id === selectedBlockTermId);
  const selectedBlock = blockValid
    ? activeTimeBlocks.find((b) => b.term.id === selectedBlockTermId)!
    : (defaultClass && activeTimeBlocks.find((b) => b.term.id === defaultClass.termId)) || activeTimeBlocks[0] || null;

  const effectiveTerm = isCustomMode ? selectedBlock?.term ?? null : activeTerm;
  const scopedClasses = isCustomMode
    ? classes.filter((c) => c.termId === selectedBlock?.term.id)
    : classes;

  function toggleSession(s: Session) {
    setSessions((prev) =>
      prev.includes(s)
        ? prev.filter((x) => x !== s)
        : ([...prev, s].sort() as Session[])
    );
  }

  async function generate() {
    const cls = classes.find((c) => c.id === selectedClassId);
    if (!cls || !institutionId) return;
    if (scope !== 'summary' && sessions.length === 0) return;

    const today = toISO(new Date());
    const termStart = effectiveTerm?.startDate ?? today;
    const termEnd   = effectiveTerm?.endDate   ?? today;
    const maxEnd    = termEnd < today ? termEnd : today;

    let startDate: string;
    let endDate: string;
    let effectiveSessions: Session[];
    let mode: 'detail' | 'summary';

    if (scope === 'week') {
      const monday = getMondayOfCurrentWeek();
      startDate = monday < termStart ? termStart : monday;
      endDate = maxEnd;
      effectiveSessions = sessions;
      mode = 'detail';
    } else if (scope === 'term') {
      startDate = termStart;
      endDate = maxEnd;
      effectiveSessions = sessions;
      mode = 'detail';
    } else {
      // summary — full term, both sessions, totals-only PDF
      startDate = termStart;
      endDate = maxEnd;
      effectiveSessions = ['AM', 'PM'];
      mode = 'summary';
    }

    setGenerating(true);
    setError(null);
    setPdfData(null);

    try {
      // Fetch students
      const studentSnap = await getDocs(
        query(
          collection(db, 'users'),
          where('institutionId', '==', institutionId),
          where('role', '==', 'student'),
          where('classId', '==', selectedClassId),
        )
      );
      const students = studentSnap.docs
        .map((d) => ({ uid: d.id, name: (d.data().name as string) ?? d.id }))
        .sort((a, b) => {
          const sA = a.name.split(' ').pop()?.toLowerCase() ?? '';
          const sB = b.name.split(' ').pop()?.toLowerCase() ?? '';
          return sA.localeCompare(sB);
        });

      // Fetch attendance docs in range
      const attSnap = await getDocs(
        query(
          institutionCollection(institutionId, 'generalAttendance'),
          where('classId', '==', selectedClassId),
          where('date', '>=', startDate),
          where('date', '<=', endDate),
        )
      );

      const dateSet = new Set<string>();
      const recordMap: Record<string, Record<string, AttendanceState | null>> = {};

      attSnap.docs.forEach((d) => {
        const data = d.data() as GeneralAttendanceDocument;
        if (!effectiveSessions.includes(data.session)) return;
        dateSet.add(data.date);
        const key = `${data.date}_${data.session}`;
        recordMap[key] = {};
        for (const [sid, rec] of Object.entries(data.records)) {
          recordMap[key][sid] = rec.state as AttendanceState;
        }
      });

      const dates = Array.from(dateSet).sort();

      const data: AttendancePDFData = {
        institutionName: cls.name ? `${cls.name} — Attendance` : 'Attendance',
        className: cls.name,
        termName: effectiveTerm?.name ?? 'Term',
        dateRangeLabel: formatRangeLabel(startDate, endDate),
        sessions: effectiveSessions,
        students,
        dates,
        records: recordMap,
        exportedAt: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
        mode,
      };

      setPdfData(data);
    } catch {
      setError('Failed to fetch attendance data. Check your connection and try again.');
    } finally {
      setGenerating(false);
    }
  }

  if (!open) return null;

  // The shared dialog (components/DialogShell.tsx): Escape and the X close it, except while the PDF data is being
  // fetched; focus starts on the first select.
  return (
    <DialogShell title="Export Attendance Register" onClose={onClose} busy={generating}>
        {USE_MOCK ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">PDF export is not available in demo mode.</p>
        ) : calTimedOut ? (
          <p className="text-sm text-red-500 dark:text-red-400">Something went wrong. Please contact your administrator.</p>
        ) : calLoading ? (
          <div className="h-8 w-32 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />
        ) : (
          <div className="space-y-4">
            {/* Time Block (§3.2, custom-mode only) — scopes the class list below */}
            {isCustomMode && (
              <div>
                <label htmlFor={`${fieldId}-block`} className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Time Block</label>
                <select
                  id={`${fieldId}-block`}
                  value={selectedBlock?.term.id ?? ''}
                  onChange={(e) => {
                    const newTermId = e.target.value;
                    setSelectedBlockTermId(newTermId);
                    if (!classes.some((c) => c.id === selectedClassId && c.termId === newTermId)) {
                      setSelectedClassId('');
                    }
                    setPdfData(null);
                  }}
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-sky-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                >
                  {activeTimeBlocks.map((b) => (
                    <option key={b.term.id} value={b.term.id}>{b.year.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Class */}
            <div>
              <label htmlFor={`${fieldId}-class`} className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Class</label>
              <select
                id={`${fieldId}-class`}
                value={selectedClassId}
                onChange={(e) => { setSelectedClassId(e.target.value); setPdfData(null); }}
                className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-sky-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
              >
                <option value="">Select a class…</option>
                {scopedClasses.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            {/* Scope */}
            <div>
              <span id={`${fieldId}-scope`} className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Scope</span>
              <div role="group" aria-labelledby={`${fieldId}-scope`} className="flex rounded-md border border-gray-300 dark:border-gray-700 overflow-hidden">
                {(['week', 'term', 'summary'] as Scope[]).map((s, i) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={scope === s}
                    onClick={() => { setScope(s); setPdfData(null); }}
                    className={`flex-1 py-2 text-sm font-medium transition-colors ${
                      scope === s
                        ? 'bg-sky-700 text-white'
                        : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'
                    } ${i < 2 ? 'border-r border-gray-300 dark:border-gray-700' : ''}`}
                  >
                    {SCOPE_LABELS[s]}
                  </button>
                ))}
              </div>
              {scope === 'summary' && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Totals only — one row per student, no daily grid. Always includes both sessions.
                </p>
              )}
            </div>

            {/* Sessions — hidden for summary (always AM + PM) */}
            {scope !== 'summary' && (
              <div>
                <span id={`${fieldId}-sessions`} className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Sessions</span>
                <div role="group" aria-labelledby={`${fieldId}-sessions`} className="flex gap-4">
                  {(['AM', 'PM'] as Session[]).map((s) => (
                    <label key={s} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sessions.includes(s)}
                        onChange={() => { toggleSession(s); setPdfData(null); }}
                        className="rounded border-gray-300"
                      />
                      {s}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
            )}

            {/* Actions */}
            <div className="flex gap-3 justify-end pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={generating}
                className={DIALOG_SECONDARY_CLS}
              >
                Cancel
              </button>

              {!pdfData ? (
                <button
                  type="button"
                  onClick={generate}
                  disabled={generating || !selectedClassId || (scope !== 'summary' && sessions.length === 0)}
                  className={DIALOG_PRIMARY_CLS}
                  style={DIALOG_PRIMARY_STYLE}
                >
                  {generating ? 'Generating…' : 'Generate'}
                </button>
              ) : (
                <Suspense
                  fallback={
                    <span className="inline-flex items-center rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white opacity-60">
                      Preparing…
                    </span>
                  }
                >
                  <AttendancePDFDownload
                    data={pdfData}
                    fileName={`attendance-${pdfData.className.replace(/\s+/g, '-').toLowerCase()}-${scope}.pdf`}
                  />
                </Suspense>
              )}
            </div>

            {pdfData && (
              <p className="text-xs text-gray-500 dark:text-gray-400 text-center">
                {pdfData.students.length} student{pdfData.students.length !== 1 ? 's' : ''} ·{' '}
                {pdfData.mode === 'summary'
                  ? 'Summary view'
                  : `${pdfData.dates.length} day${pdfData.dates.length !== 1 ? 's' : ''} · ${pdfData.sessions.join(' + ')}`}
              </p>
            )}
          </div>
        )}
    </DialogShell>
  );
}
