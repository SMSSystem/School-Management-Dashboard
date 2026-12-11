import { useMemo, useState } from 'react';
import type { AcademicYearDocument, TermDocument } from '@/lib/firebase';
import { useAuth } from '@/lib/AuthContext';
import { canManage } from '@/lib/roleCapabilities';
import { saveTermEdits } from '@/lib/academicCalendarSave';
import { formatDate } from '@/lib/academicCalendarLogic';
import { TermsSection } from './TermsSection';
import { NonSchoolDaysSection } from './NonSchoolDaysSection';
import { todayIso } from '@/lib/isoDate';
import { useTermDateSave } from '@/hooks/useTermDateSave';

// ─── Management View ───────────────────────────────────────────────────────────

export function AcademicCalendarManagementView({
  activeYear,
  draftYear,
  terms: activeTerms,
  onViewDraft,
}: {
  activeYear: AcademicYearDocument & { id: string };
  draftYear: (AcademicYearDocument & { id: string }) | null;
  terms: (TermDocument & { id: string })[];
  onViewDraft: () => void;
}) {
  const { institutionId, role } = useAuth();
  // A spectator sees the terms and days off but cannot change them.
  const mayEdit = canManage(role);
  const [editingTermId, setEditingTermId] = useState<string | null>(null);
  const [termEdits, setTermEdits] = useState<Partial<TermDocument>>({});
  const [savingTerm, setSavingTerm] = useState(false);
  // New dates are checked (S13), and the term's assignments follow them (S24, S25): useTermDateSave.ts.
  const termSave = useTermDateSave(institutionId);

  async function saveTerm(termId: string) {
    if (!institutionId || institutionId === '*') return;
    const term = activeTerms.find((t) => t.id === termId);
    if (!term) return;
    setSavingTerm(true);
    const saved = await termSave.save({
      termId,
      original: { startDate: term.startDate, endDate: term.endDate },
      next: { startDate: termEdits.startDate ?? term.startDate, endDate: termEdits.endDate ?? term.endDate },
      saveTerm: () => saveTermEdits(institutionId, termId, termEdits),
    });
    setSavingTerm(false);
    if (saved) {
      setEditingTermId(null);
      setTermEdits({});
    }
  }

  const today = todayIso();
  const scope = useMemo(
    () => ({ academicYearId: activeYear.id, startDate: activeYear.startDate, endDate: activeYear.endDate }),
    [activeYear.id, activeYear.startDate, activeYear.endDate],
  );
  const sortedTerms = [...activeTerms].sort((a, b) => (a.termNumber ?? 0) - (b.termNumber ?? 0));

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-3xl">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Academic Calendar</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            {activeYear.name} · {formatDate(activeYear.startDate)} → {formatDate(activeYear.endDate)}
          </p>
        </div>
        {mayEdit && draftYear && (
          <button
            id="tour-academic-calendar-draft-pending"
            type="button"
            onClick={onViewDraft}
            className="text-xs font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-md px-3 py-1.5"
          >
            {draftYear.name} pending →
          </button>
        )}
      </div>

      {/* Terms */}
      <TermsSection
        sortedTerms={sortedTerms}
        editingTermId={editingTermId}
        setEditingTermId={setEditingTermId}
        termEdits={termEdits}
        setTermEdits={setTermEdits}
        savingTerm={savingTerm}
        saveTerm={saveTerm}
        termSave={termSave}
        today={today}
        mayEdit={mayEdit}
      />

      {/* Holidays and days off */}
      {institutionId && institutionId !== '*' && (
        <NonSchoolDaysSection institutionId={institutionId} scope={scope} mayEdit={mayEdit} />
      )}
    </div>
  );
}
