import { useEffect, useState } from 'react';
import { doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { directoryLogo, keepFreshPlan, logoFingerprint } from '@/lib/directoryLogo';
import { useAuth } from '@/lib/AuthContext';
import { onLoadError, reportError } from '@/lib/reportError';
import { institutionCollection } from '@/lib/paths';
import type { RegistrationDirectoryEntry } from '@/lib/firebase';

type ActiveYear = { id: string; name: string };
type OpenTimeBlock = { academicYearId: string; name: string; startDate: string; endDate: string };

// Order-independent comparison — used only to decide whether the directory
// entry's openTimeBlocks is stale, so field order/array order don't matter.
function sameOpenBlocks(a: OpenTimeBlock[], b: OpenTimeBlock[]): boolean {
  if (a.length !== b.length) return false;
  const key = (x: OpenTimeBlock) => `${x.academicYearId}|${x.name}|${x.startDate}|${x.endDate}`;
  const aKeys = new Set(a.map(key));
  return b.every((x) => aKeys.has(key(x)));
}

/** The calendar fields of an entry that takes registrations: the open Time Blocks, or the active year. */
function calendarFields(isCustomMode: boolean, openBlocks: OpenTimeBlock[], activeYear: ActiveYear | null) {
  return isCustomMode
    ? { openTimeBlocks: openBlocks }
    : { activeAcademicYearId: activeYear!.id, activeAcademicYearName: activeYear!.name };
}

/** Merges fields into the school's directory entry, stamped with when and by whom. */
function writeEntry(institutionId: string, fields: Partial<RegistrationDirectoryEntry>, uid: string): Promise<void> {
  return setDoc(
    doc(db, 'registration_directory', institutionId),
    { ...fields, updatedAt: serverTimestamp(), updatedBy: uid },
    { merge: true },
  );
}

export default function RegistrationDirectoryToggle() {
  const { user, institutionId, institution } = useAuth();
  const isCustomMode = institution?.calendarMode === 'custom';
  const [activeYear, setActiveYear] = useState<ActiveYear | null>(null);
  const [openBlocks, setOpenBlocks] = useState<OpenTimeBlock[]>([]);
  const [checkingYear, setCheckingYear] = useState(true);
  const [entry, setEntry] = useState<RegistrationDirectoryEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasActiveCalendar = isCustomMode ? openBlocks.length > 0 : !!activeYear;
  // The switch and keep-fresh both record what they wrote in the local copy of the entry, so keep-fresh does not
  // find it stale and write it again (true even if a keep-fresh run was cancelled after its write).
  const recordWrite = (fields: Partial<RegistrationDirectoryEntry>) =>
    setEntry((prev) => ({ ...(prev ?? ({} as RegistrationDirectoryEntry)), ...fields }) as RegistrationDirectoryEntry);

  // Find the institution's active academic year(s) — this is the signed-in
  // admin's own read, fully permitted by the existing institutions/{id}/
  // academicYears rule (isSignedIn() && inMyInstitution()). Custom-mode
  // institutions can have several simultaneously active (§2, §3) — there's
  // no "the" active year to single out the way academic-mode always has.
  useEffect(() => {
    if (!institutionId || institutionId === '*') return;
    setCheckingYear(true);
    getDocs(
      query(institutionCollection(institutionId, 'academicYears'), where('status', '==', 'active')),
    ).then((snap) => {
      if (isCustomMode) {
        setOpenBlocks(
          snap.docs.map((d) => ({
            academicYearId: d.id,
            name: (d.data().name as string) ?? d.id,
            startDate: d.data().startDate as string,
            endDate: d.data().endDate as string,
          })),
        );
        setActiveYear(null);
      } else {
        const d = snap.docs[0];
        setActiveYear(d ? { id: d.id, name: (d.data().name as string) ?? d.id } : null);
        setOpenBlocks([]);
      }
      setCheckingYear(false);
    }, onLoadError('the active academic year', () => setCheckingYear(false)));
  }, [institutionId, isCustomMode]);

  // Load the current directory entry, if one exists.
  useEffect(() => {
    if (!institutionId || institutionId === '*') return;
    getDoc(doc(db, 'registration_directory', institutionId)).then((snap) => {
      setEntry(snap.exists() ? (snap.data() as RegistrationDirectoryEntry) : null);
    }, onLoadError('the registration settings'));
  }, [institutionId]);

  // Keep-fresh: if the directory is already accepting registrations and the
  // active calendar data has since changed (or the institution's name/logo
  // changed), silently re-sync on every visit to this settings section —
  // closes the staleness gap a stale registration_directory entry would
  // otherwise create without needing a Cloud Function trigger. The entry holds
  // a small copy of the logo, so the logo is compared by the fingerprint of the
  // full logo it was made from (lib/directoryLogo.ts), and a new copy is made
  // only when that differs. An entry written before the copies existed has no
  // fingerprint, so its full-size logo is replaced by a copy on the next visit.
  useEffect(() => {
    if (!institutionId || institutionId === '*' || !user || !institution) return;
    if (!entry?.acceptingRegistrations || !hasActiveCalendar) return;
    let cancelled = false;
    const calendarStale = isCustomMode
      ? !sameOpenBlocks(entry.openTimeBlocks ?? [], openBlocks)
      : entry.activeAcademicYearId !== activeYear!.id;
    const sync = async () => {
      const logoSourceNow = await logoFingerprint(institution.logoUrl);
      const plan = keepFreshPlan({ entry, name: institution.name, logoSourceNow, calendarStale });
      if (cancelled || !plan.write) return;
      const logo = plan.logo ? await directoryLogo(institution.logoUrl) : {};
      if (cancelled) return;
      const fields = {
        name: institution.name,
        ...logo,
        acceptingRegistrations: true,
        ...calendarFields(isCustomMode, openBlocks, activeYear),
      };
      await writeEntry(institutionId, fields, user.uid);
      recordWrite(fields);
    };
    // A background sync: a refused write is logged, not shown as a toast.
    sync().catch((err) => reportError(err, { what: 'the registration directory', quiet: true }));
    return () => { cancelled = true; };
  }, [entry, activeYear, openBlocks, isCustomMode, hasActiveCalendar, institution, institutionId, user]);

  const isChecked = entry?.acceptingRegistrations ?? false;

  const toggle = async (next: boolean) => {
    if (!institutionId || institutionId === '*' || !user) return;
    setError(null);
    if (next && !hasActiveCalendar) {
      setError(
        isCustomMode
          ? 'Set up at least one active Time Block on the Academic Calendar page before accepting registrations.'
          : 'Set an active academic year on the Academic Calendar page before accepting registrations.',
      );
      return;
    }
    setSaving(true);
    try {
      const fields = {
        name: institution?.name ?? '',
        ...(await directoryLogo(institution?.logoUrl)),
        acceptingRegistrations: next,
        ...(next && hasActiveCalendar ? calendarFields(isCustomMode, openBlocks, activeYear) : {}),
      };
      await writeEntry(institutionId, fields, user.uid);
      recordWrite(fields);
    } catch {
      setError('Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-950 rounded-lg border border-gray-200 dark:border-gray-800 p-4 sm:p-6 mt-4">
      <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Student Registration</h2>
      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
        When enabled, your institution appears on the public registration page and prospective families can
        submit a registration form for review.
      </p>

      <label className="flex items-center gap-3 mt-4 cursor-pointer">
        <input
          type="checkbox"
          checked={isChecked}
          // Greyed out only when there's no active calendar data AND the
          // toggle is currently off — turning an already-active toggle back
          // off must always stay available, even if that data later disappears.
          disabled={saving || checkingYear || (!hasActiveCalendar && !isChecked)}
          onChange={(e) => toggle(e.target.checked)}
          className="accent-sky-500 w-4 h-4 disabled:opacity-50 disabled:cursor-not-allowed"
        />
        <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
          Accept new student registrations
        </span>
      </label>

      {!checkingYear && !hasActiveCalendar && (
        <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
          {isCustomMode
            ? 'No active Time Block found. Set one up on the Academic Calendar page first.'
            : 'No active academic year found. Set one on the Academic Calendar page first.'}
        </p>
      )}
      {isCustomMode && openBlocks.length > 0 && (
        <p className="mt-2 text-xs text-gray-400">
          Applicants will be able to choose from {openBlocks.length} open time block{openBlocks.length === 1 ? '' : 's'}:{' '}
          {openBlocks.map((b) => b.name).join(', ')}.
        </p>
      )}
      {!isCustomMode && activeYear && (
        <p className="mt-2 text-xs text-gray-400">Registrations will be filed under {activeYear.name}.</p>
      )}
      {error && <p className="mt-2 text-xs text-red-500">{error}</p>}
    </div>
  );
}
