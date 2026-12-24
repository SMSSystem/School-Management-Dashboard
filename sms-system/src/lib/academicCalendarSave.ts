import { doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where, writeBatch, type WriteBatch } from 'firebase/firestore';
import { db, type AcademicYearDocument, type TermDocument, type NonSchoolDayDocument } from '@/lib/firebase';
import { queryClient } from '@/lib/queryClient';
import { institutionCollection, institutionDoc } from '@/lib/paths';
import { todayIso, weekdayOfIso } from '@/lib/isoDate';
import { reportError } from '@/lib/reportError';
import { removeGroupSetsOf } from '@/lib/groupSets/removeScope';
import { ruleHolidayOfDoc, wizardHolidayDoc } from '@/lib/publicHolidayDocs';
import {
  buildYearName,
  defaultTermsFor,
  initialHolidaysFor,
  nextYearDraftFor,
  termStatusFor,
  type CustomNSD,
  type WizardHoliday,
  type WizardTerm,
} from '@/lib/academicCalendarLogic';

// Every read and write of the Academic Calendar page (scenes/(dashboard)/academic-calendar): the set-up and
// draft-edit wizards, the time-block wizards, activating a draft, session days, term edits, non-school days
// and the automatic next-year draft. Each write keeps the cache invalidation that follows it, because none of
// it goes through FormModal and nothing else refreshes the shared calendar queries. Moved from the page as it
// was: the order of the writes is part of what they do.

// ─── Reads ────────────────────────────────────────────────────────────────────

/** A draft year's already-saved terms and non-school days, as the wizard's own state (empty if never saved). */
export async function fetchDraftYearDetails(institutionId: string, yearId: string) {
  const [termsSnap, nsdSnap] = await Promise.all([
    getDocs(query(institutionCollection(institutionId, 'terms'), where('academicYearId', '==', yearId))),
    getDocs(query(institutionCollection(institutionId, 'nonSchoolDays'), where('academicYearId', '==', yearId))),
  ]);

  const loadedTerms = termsSnap.docs
    .map((d) => d.data() as TermDocument)
    .sort((a, b) => (a.termNumber ?? 0) - (b.termNumber ?? 0))
    .map((t) => ({
      number: t.termNumber as 1 | 2 | 3,
      name: t.name,
      defaultName: t.defaultName ?? t.name,
      startDate: t.startDate,
      endDate: t.endDate,
    }));

  // Every public holiday comes back, on or off, single day or Gazette range. Turned-off ones come back unticked;
  // rule-filled ones keep their rule (publicHolidayDocs.ts) and the rest keep their doc id, so saving the draft again
  // writes each one in place instead of dropping it.
  const loadedHolidays = nsdSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as NonSchoolDayDocument) }))
    .filter((n) => n.source === 'public_holiday' && (n.type === 'range' ? n.startDate && n.endDate : n.date))
    .map((n) => ({ ...n, first: (n.type === 'range' ? n.startDate : n.date) as string }))
    .sort((a, b) => a.first.localeCompare(b.first))
    .map((n, i): WizardHoliday => {
      const rule = ruleHolidayOfDoc(n.id, n.holidayKey);
      return {
        id: i,
        name: n.reason,
        isoDate: n.first,
        ...(n.type === 'range' ? { endDate: n.endDate as string } : {}),
        ...(rule
          ? { key: rule.key, rule: { statutoryDate: rule.statutoryDate, observedDate: rule.observedDate } }
          : { docId: n.id, ...(n.holidayKey ? { storedKey: n.holidayKey } : {}) }),
        ...(n.statutoryDate ? { statutoryDate: n.statutoryDate } : {}),
        ...(n.editedByAdmin ? { edited: true } : {}),
        interacted: true,
        confirmed: n.isActive !== false,
      };
    });

  const loadedNSDs = nsdSnap.docs
    .map((d) => ({ docId: d.id, ...(d.data() as NonSchoolDayDocument) }))
    .filter((n) => n.source === 'institution_specific')
    .map((n, i): CustomNSD => ({
      id: i + 1,
      type: n.type,
      date: n.date ?? '',
      startDate: n.startDate ?? '',
      endDate: n.endDate ?? '',
      reason: n.reason,
      docId: n.docId,
    }));

  return { terms: loadedTerms, holidays: loadedHolidays, customNSDs: loadedNSDs };
}

// ─── Guard: does removing a day discard already-recorded attendance? ──────────
//
// Item 2 of EDIT_TIME_BLOCK_SCHOOL_WEEK_DAYS_REMEDIATION_PLAN.md §4.2.
// General registers store a raw `date` string and subject registers a raw
// `sessionDate` (no frozen "was this a valid school day" flag) — isSchoolDay() and
// isSubjectSessionDay() (lib/sessions/) re-derive validity live from whatever
// schoolWeekDays currently is, so removing a day that already has
// attendance recorded on it would silently reinterpret history rather than
// just changing future behavior. Firestore can't query "day-of-week of a
// date string" server-side, so this reads every attendance doc for this
// time block and checks client-side — bounded by however many sessions
// this specific block has ever had (§4.2's read-cost note: fine at the
// "once-a-week, one programme" scale custom-mode institutions are built
// for, not a free-tier concern).
export async function findAttendanceOnRemovedDays(
  institutionId: string,
  yearId: string,
  removedDays: number[],
): Promise<{ day: number; exampleDate: string } | null> {
  const [general, subject] = await Promise.all([
    getDocs(
      query(institutionCollection(institutionId, 'generalAttendance'), where('academicYearId', '==', yearId)),
    ),
    getDocs(
      query(institutionCollection(institutionId, 'subjectAttendance'), where('academicYearId', '==', yearId)),
    ),
  ]);
  const dates = [
    ...general.docs.map((d) => d.data().date as string),
    ...subject.docs.map((d) => d.data().sessionDate as string),
  ];
  for (const date of dates) {
    const day = weekdayOfIso(date);
    if (removedDays.includes(day)) return { day, exampleDate: date };
  }
  return null;
}

// ─── The set-up wizard's two saves ────────────────────────────────────────────

type WizardInput = {
  institutionId: string;
  yearStart: string;
  yearEnd: string;
  schoolWeekDays: number[];
  terms: WizardTerm[];
  holidays: WizardHoliday[];
  customNSDs: CustomNSD[];
};

/**
 * A year's terms, added to the batch that writes the year, at their fixed ids (`${yearId}_${number}`). A renamed
 * grade-tracking period label (Item 5.3) is kept when the term is written again. A draft year's terms are all
 * `upcoming` (`draft`): CurrentTermContext takes the first `active` term of any year, so a draft term must never be one
 * before activateDraftYear sets the statuses by date.
 */
function setYearTerms(
  batch: WriteBatch,
  institutionId: string,
  yearId: string,
  terms: WizardTerm[],
  todayISO: string,
  { draft = false, labelOverrides }: { draft?: boolean; labelOverrides?: Map<string, Record<string, string> | undefined> } = {},
): void {
  for (const t of terms) {
    const termId = `${yearId}_${t.number}`;
    const periodLabelOverrides = labelOverrides?.get(termId);
    batch.set(institutionDoc(institutionId, 'terms', termId), {
      institutionId,
      academicYearId: yearId,
      termNumber: t.number,
      name: t.name,
      defaultName: t.defaultName,
      startDate: t.startDate,
      endDate: t.endDate,
      status: draft ? 'upcoming' : termStatusFor(t.startDate, t.endDate, todayISO),
      ...(periodLabelOverrides ? { periodLabelOverrides } : {}),
    });
  }
}

/**
 * A year's or block's public holidays and school closures, added to the batch that writes it (spec S-1: all or
 * nothing). Holidays from the rules get their fixed `ph_` id; unticked ones are kept turned off (S-3). A day a draft
 * read back keeps its own id; new closures and Gazette days get automatic ids. Returns the ids it wrote over, so a draft
 * save knows which stored days it kept.
 */
export function setYearDays(
  batch: WriteBatch,
  institutionId: string,
  academicYearId: string,
  holidays: WizardHoliday[],
  customNSDs: CustomNSD[],
): Set<string> {
  const days = institutionCollection(institutionId, 'nonSchoolDays');
  const keptIds = new Set<string>();
  for (const h of holidays) {
    const plan = wizardHolidayDoc(academicYearId, h);
    if (!plan.id && !h.confirmed) continue; // a new day never stored: nothing to tick again later
    if (plan.id) keptIds.add(plan.id);
    batch.set(plan.id ? doc(days, plan.id) : doc(days), {
      institutionId,
      academicYearId,
      ...plan.fields,
      createdAt: serverTimestamp(),
    });
  }
  for (const n of customNSDs) {
    if (n.docId) keptIds.add(n.docId);
    batch.set(n.docId ? doc(days, n.docId) : doc(days), {
      institutionId,
      academicYearId,
      type: n.type,
      ...(n.type === 'single' ? { date: n.date } : { startDate: n.startDate, endDate: n.endDate }),
      reason: n.reason,
      source: 'institution_specific',
      isActive: true,
      createdAt: serverTimestamp(),
    });
  }
  return keptIds;
}

/**
 * Editing an existing draft (Item 12.2): update the draft doc in place (status stays 'draft' — activation is
 * DraftYearConfirmation's job), and delete-and-recreate its terms/non-school days so this save fully
 * reflects the wizard's current state.
 */
export async function saveDraftYear({
  yearId,
  actor,
  ...w
}: WizardInput & {
  yearId: string;
  /** Who is saving, for the audit entries of any group sets a dropped term takes with it. */
  actor?: { uid: string; name: string };
}): Promise<void> {
  const { institutionId, yearStart, yearEnd, schoolWeekDays, terms, holidays, customNSDs } = w;
  const todayISO = todayIso(); // Jamaica's date, not UTC's (isoDate.ts)

  const batch = writeBatch(db);
  batch.update(institutionDoc(institutionId, 'academicYears', yearId), {
    startDate: yearStart,
    endDate: yearEnd,
    schoolWeekDays,
  });

  const [existingTermsSnap, existingNSDSnap] = await Promise.all([
    getDocs(query(institutionCollection(institutionId, 'terms'), where('academicYearId', '==', yearId))),
    getDocs(query(institutionCollection(institutionId, 'nonSchoolDays'), where('academicYearId', '==', yearId))),
  ]);
  // Preserve any admin-renamed grade-tracking period labels (Item 5.3)
  // across the delete-and-recreate below — term IDs are deterministic
  // (`${yearId}_${t.number}`), so the recreated doc for a given term
  // number is the same doc the override was saved on.
  const existingLabelOverrides = new Map<string, Record<string, string> | undefined>();
  existingTermsSnap.docs.forEach((d) => {
    existingLabelOverrides.set(d.id, (d.data() as TermDocument).periodLabelOverrides);
  });

  existingTermsSnap.docs.forEach((d) => batch.delete(d.ref));
  setYearTerms(batch, institutionId, yearId, terms, todayISO, { draft: true, labelOverrides: existingLabelOverrides });

  // The year's days are written again from the wizard. A holiday from the rules is overwritten at its fixed id, or
  // turned off if the wizard no longer has it, never deleted: the rules refuse that (H9). Other days are deleted.
  const rewritten = setYearDays(batch, institutionId, yearId, holidays, customNSDs);
  for (const d of existingNSDSnap.docs) {
    if (rewritten.has(d.id)) continue;
    if ('holidayKey' in d.data()) batch.update(d.ref, { isActive: false });
    else batch.delete(d.ref);
  }

  await batch.commit();

  // Remediation plan §5, row 1 — this batch touches academicYears
  // (update), terms (delete+recreate), and nonSchoolDays
  // (delete+recreate), and none of it goes through FormModal, so
  // nothing else invalidates useInstitutionAcademicCalendar()'s cache
  // for it. Prefix-only keys ([collection, institutionId]) so this
  // matches both the academic-mode and custom-mode query key variants
  // (react-query's invalidateQueries does prefix matching by default).
  queryClient.invalidateQueries({ queryKey: ['academicYears', institutionId] });
  queryClient.invalidateQueries({ queryKey: ['terms', institutionId] });
  queryClient.invalidateQueries({ queryKey: ['nonSchoolDays', institutionId] });

  // A term the wizard no longer has takes its group sets with it (PR W1b), as a Terms-page delete does. The terms are
  // already saved, so a failure here is reported, not thrown.
  if (!actor) return;
  const keptTermIds = new Set(terms.map((t) => `${yearId}_${t.number}`));
  for (const d of existingTermsSnap.docs) {
    if (keptTermIds.has(d.id)) continue;
    await removeGroupSetsOf({ institutionId, field: 'termId', id: d.id, actor }).catch((err) =>
      reportError(err, { what: 'the group sets of a removed term' }),
    );
  }
}

/**
 * First-time set-up: the active year, its terms, its public holidays and its school closures in one batch, so a
 * failure leaves nothing half-saved (spec S-1).
 */
export async function createAcademicYear({ uid, ...w }: WizardInput & { uid: string }): Promise<void> {
  const { institutionId, yearStart, yearEnd, schoolWeekDays, terms, holidays, customNSDs } = w;
  const now = new Date().toISOString();
  const todayISO = todayIso(); // Jamaica's date, not UTC's (isoDate.ts)

  const batch = writeBatch(db);
  const yearName = buildYearName(yearStart, yearEnd);
  const yearId = `${institutionId}_${yearName}`;

  // Academic year
  batch.set(institutionDoc(institutionId, 'academicYears', yearId), {
    institutionId,
    name: yearName,
    startDate: yearStart,
    endDate: yearEnd,
    status: 'active',
    schoolWeekDays,
    createdAt: serverTimestamp(),
    confirmedAt: now,
    confirmedBy: uid,
  });

  setYearTerms(batch, institutionId, yearId, terms, todayISO);

  setYearDays(batch, institutionId, yearId, holidays, customNSDs);
  await batch.commit();

  // Remediation plan §5, row 2 — same reasoning as the draft-edit path
  // above: academicYears + terms + nonSchoolDays all written here,
  // none of it through FormModal.
  queryClient.invalidateQueries({ queryKey: ['academicYears', institutionId] });
  queryClient.invalidateQueries({ queryKey: ['terms', institutionId] });
  queryClient.invalidateQueries({ queryKey: ['nonSchoolDays', institutionId] });
}

// ─── Custom-calendar mode ─────────────────────────────────────────────────────

/**
 * A new time block (CUSTOM_CALENDAR_MODE_SPEC.md §2): one academic year with exactly one term, sharing the
 * admin's one name. Written by both the first-time wizard and the quick-create modal.
 */
export async function createTimeBlock({
  institutionId,
  uid,
  name,
  startDate,
  endDate,
  schoolWeekDays,
  holidays,
}: {
  institutionId: string;
  uid: string;
  name: string;
  startDate: string;
  endDate: string;
  schoolWeekDays: number[];
  /** The reviewed public holidays inside the block's dates (spec H3), written in the same batch. */
  holidays: WizardHoliday[];
}): Promise<void> {
  const now = new Date().toISOString();
  const todayISO = todayIso(); // Jamaica's date, not UTC's (isoDate.ts)
  const yearRef = doc(institutionCollection(institutionId, 'academicYears'));
  const termRef = doc(institutionCollection(institutionId, 'terms'));

  const batch = writeBatch(db);
  batch.set(yearRef, {
    institutionId,
    name: name.trim(),
    startDate,
    endDate,
    status: 'active',
    schoolWeekDays,
    createdAt: serverTimestamp(),
    confirmedAt: now,
    confirmedBy: uid,
  });
  batch.set(termRef, {
    institutionId,
    academicYearId: yearRef.id,
    termNumber: 1,
    name: name.trim(),
    defaultName: name.trim(),
    startDate,
    endDate,
    status: termStatusFor(startDate, endDate, todayISO),
  });
  setYearDays(batch, institutionId, yearRef.id, holidays, []);
  await batch.commit();
  // Remediation plan §5, rows 3 and 4 — academicYears + terms batch, bespoke
  // write outside FormModal.
  queryClient.invalidateQueries({ queryKey: ['academicYears', institutionId] });
  queryClient.invalidateQueries({ queryKey: ['terms', institutionId] });
  queryClient.invalidateQueries({ queryKey: ['nonSchoolDays', institutionId] });
}

/** Changes a time block's session days (the caller has already checked no attendance sits on a removed day). */
export async function updateSessionDays(institutionId: string, yearId: string, schoolWeekDays: number[]): Promise<void> {
  await updateDoc(institutionDoc(institutionId, 'academicYears', yearId), { schoolWeekDays });
  // Same 2-segment prefix invalidation convention as the caching
  // remediation plan's §5 — every consumer's cached academicYears read
  // (ClassForm, Attendance pages, the dashboards, CurrentTermContext,
  // ...) picks up the change without a reload.
  queryClient.invalidateQueries({ queryKey: ['academicYears', institutionId] });
}

// ─── Drafts ───────────────────────────────────────────────────────────────────

/**
 * Activates a draft year and, if there is one, marks the previous year completed. Term statuses are set in the same
 * batch: the new year's by today's date, and every term of the previous year `completed`, so no old or draft term is
 * left `active` (CurrentTermContext takes the first `active` term it finds).
 */
export async function activateDraftYear({
  draftYear,
  previousYearId,
  uid,
}: {
  draftYear: { institutionId: string; id: string };
  previousYearId: string | null;
  uid: string;
}): Promise<void> {
  const yearIds = previousYearId ? [draftYear.id, previousYearId] : [draftYear.id];
  const termsSnap = await getDocs(
    query(institutionCollection(draftYear.institutionId, 'terms'), where('academicYearId', 'in', yearIds)),
  );
  const todayISO = todayIso(); // Jamaica's date, not UTC's (isoDate.ts)
  const batch = writeBatch(db);
  for (const d of termsSnap.docs) {
    const t = d.data() as TermDocument;
    const status = t.academicYearId === draftYear.id ? termStatusFor(t.startDate, t.endDate, todayISO) : 'completed';
    if (t.status !== status) batch.update(d.ref, { status });
  }
  // Activate the draft year
  batch.update(institutionDoc(draftYear.institutionId, 'academicYears', draftYear.id), {
    status: 'active',
    confirmedAt: new Date().toISOString(),
    confirmedBy: uid,
  });
  // Mark previous year completed
  if (previousYearId) {
    batch.update(institutionDoc(draftYear.institutionId, 'academicYears', previousYearId), { status: 'completed' });
  }
  await batch.commit();
  // Remediation plan §5, row 5 — activation, previous-year completion and the terms' statuses, bespoke writes outside
  // FormModal.
  queryClient.invalidateQueries({ queryKey: ['academicYears', draftYear.institutionId] });
  queryClient.invalidateQueries({ queryKey: ['terms', draftYear.institutionId] });
}

/**
 * The draft of the next year, made when the active year has ended (never for custom-calendar institutions): the same
 * length and school week a year on, with the default terms and that year's public holidays, all ticked (spec S-2), in
 * one batch. Its id is the one set-up would give it, so two admins opening the page together write one draft, not two.
 * A failure is logged and tried again the next time an admin opens the page.
 */
export async function createNextYearDraft(
  institutionId: string,
  activeYear: Pick<AcademicYearDocument, 'startDate' | 'endDate' | 'schoolWeekDays'>,
): Promise<void> {
  const next = nextYearDraftFor(activeYear);
  const yearId = `${institutionId}_${next.name}`;
  const batch = writeBatch(db);
  try {
    // The page decided there is no draft from cached data, which can be minutes old: another admin may have made and
    // started editing it since. One read, once a year, so it is never overwritten.
    if ((await getDoc(institutionDoc(institutionId, 'academicYears', yearId))).exists()) {
      queryClient.invalidateQueries({ queryKey: ['academicYears', institutionId] });
      return;
    }
  } catch (err) {
    reportError(err, { what: "next year's draft", quiet: true });
    return;
  }
  batch.set(institutionDoc(institutionId, 'academicYears', yearId), {
    institutionId,
    name: next.name,
    startDate: next.startDate,
    endDate: next.endDate,
    status: 'draft',
    schoolWeekDays: next.schoolWeekDays,
    createdAt: serverTimestamp(),
  });
  setYearTerms(batch, institutionId, yearId, defaultTermsFor(next.startDate), todayIso(), { draft: true });
  setYearDays(batch, institutionId, yearId, initialHolidaysFor(next.startDate, next.endDate), []);
  try {
    await batch.commit();
  } catch (err) {
    reportError(err, { what: "next year's draft", quiet: true });
    return;
  }
  // Remediation plan §5, row 9.
  queryClient.invalidateQueries({ queryKey: ['academicYears', institutionId] });
  queryClient.invalidateQueries({ queryKey: ['terms', institutionId] });
  queryClient.invalidateQueries({ queryKey: ['nonSchoolDays', institutionId] });
}

// ─── The management view ──────────────────────────────────────────────────────

export async function saveTermEdits(institutionId: string, termId: string, termEdits: Partial<TermDocument>): Promise<void> {
  await updateDoc(institutionDoc(institutionId, 'terms', termId), termEdits);
  // Remediation plan §5, row 6.
  queryClient.invalidateQueries({ queryKey: ['terms', institutionId] });
}
