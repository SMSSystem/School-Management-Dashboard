import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { useInstitutionAcademicCalendar } from '@/hooks/useInstitutionAcademicCalendar';
import { useInstitutionClasses } from '@/hooks/useInstitutionClasses';
import { useInstitutionSubjects } from '@/hooks/useInstitutionSubjects';
import { getPersistedFilter, setPersistedFilter } from '@/lib/filterPersistence';
import { REGISTER_LINK_KEYS } from '@/lib/sessions/registerLink';
import { useLinkedScope } from '@/hooks/useLinkedScope';
import { useRegisterBlock } from '@/hooks/useRegisterBlock';

const FILTER_PAGE = 'subject_attendance';

// What the Subject Attendance Register page (scenes/(dashboard)/attendance/subject) is looking at: the subject and
// class chosen (remembered for the session), the time block (custom calendar mode; it starts on the app-wide current
// term), and the academic year, term and non-school days that follow from them. Subject and Class both follow the
// term and each other (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL11): the chosen block in a custom calendar, the active
// term's academic year otherwise.
export function useSubjectAttendanceScope() {
  const { institution, role, user } = useAuth();
  const linked = useRegisterLink();
  const {
    activeYear, activeTerm, nonSchoolDays,
    activeTimeBlocks, nonSchoolDaysByTermId,
    loading: calLoading, timedOut: calTimedOut,
  } = useInstitutionAcademicCalendar();
  const isCustomMode = institution?.calendarMode === 'custom';

  // Subject list — selection restored from the last selection made this
  // session (cleared on logout), per DEV_NOTES Item 6.1.
  const { data: rawSubjects = [], isSuccess: subjectsLoaded } = useInstitutionSubjects();
  // A senior teacher's subjects query isn't filtered (lib/subjectsQuery.ts), so the register keeps the subjects they
  // teach: the ones whose sessions they may change (SESSION_CHANGES_SPEC.md section 8).
  const uid = user?.uid;
  const subjects = useMemo(
    () =>
      rawSubjects
        .filter((s) => role !== 'senior_teacher' || (!!uid && (s.teacherIds ?? []).includes(uid)))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [rawSubjects, role, uid],
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState(() => linked('subject', 'selectedSubjectId'));
  const selectedSubject = subjects.find((s) => s.id === selectedSubjectId) ?? null;

  // All institution classes (used for institution-scoped subjects and the class dropdown)
  const { data: rawAllClasses = [], isSuccess: classesLoaded } = useInstitutionClasses();
  const allClasses = useMemo(
    () => [...rawAllClasses].sort((a, b) => a.name.localeCompare(b.name)),
    [rawAllClasses],
  );
  const [selectedClassId, setSelectedClassId] = useState(() => linked('class', 'selectedClassId'));
  const selectedClassName = allClasses.find((c) => c.id === selectedClassId)?.name ?? '';

  useEffect(() => {
    setPersistedFilter(FILTER_PAGE, 'selectedSubjectId', selectedSubjectId);
  }, [selectedSubjectId]);

  useEffect(() => {
    setPersistedFilter(FILTER_PAGE, 'selectedClassId', selectedClassId);
  }, [selectedClassId]);

  // ── Time Block selector (§3.2, custom-mode only): a link's block first, then the current term (useRegisterBlock).
  const [linkedBlockTermId] = useState(() => linked('block'));
  const { selectedBlock, setSelectedBlockTermId } = useRegisterBlock(activeTimeBlocks, linkedBlockTermId);

  const effectiveYear = isCustomMode ? selectedBlock?.year ?? null : activeYear;
  const effectiveTerm = isCustomMode ? selectedBlock?.term ?? null : activeTerm;
  const effectiveNonSchoolDays = isCustomMode
    ? (effectiveTerm ? nonSchoolDaysByTermId[effectiveTerm.id] ?? [] : [])
    : nonSchoolDays;

  // Subject and Class follow the term, and the Class follows the Subject (TL16: the Subject leads, so the Subject menu
  // always lists the term's subjects, even once a lone class is picked and its menu hidden). A choice that no longer
  // fits (a remembered one included) is cleared, or replaced by the only option left, once the subjects, the classes
  // and the calendar have loaded; so a subject taught in one class of the block picks that class, as before. Until then the options are not final, so the
  // page holds back its "nothing fits" notes (listsLoaded) rather than flash them while the classes load.
  const listsLoaded = subjectsLoaded && classesLoaded && !calLoading;
  const { classOptions: classesForDropdown, subjectOptions } = useLinkedScope({
    classes: allClasses,
    subjects,
    termId: effectiveTerm?.id ?? '',
    classId: selectedClassId,
    setClassId: setSelectedClassId,
    subjectId: selectedSubjectId,
    setSubjectId: setSelectedSubjectId,
    ready: listsLoaded,
    lead: 'subject',
  });

  // The class picker shows only when the subject has more than one class to choose from in this term.
  const showClassSelector = !!selectedSubject && classesForDropdown.length > 1;
  const noClassForSubject = listsLoaded && !!selectedSubject && classesForDropdown.length === 0;

  return {
    isCustomMode,
    calLoading,
    calTimedOut,
    activeTimeBlocks,
    subjects,
    subjectOptions,
    selectedSubjectId,
    setSelectedSubjectId,
    selectedSubject,
    selectedClassId,
    setSelectedClassId,
    selectedClassName,
    selectedBlock,
    setSelectedBlockTermId,
    effectiveYear,
    effectiveTerm,
    effectiveNonSchoolDays,
    classesForDropdown,
    showClassSelector,
    noClassForSubject,
    listsLoaded,
  };
}

// A link from Home's TBD banner or the Academic Calendar's Session changes list (lib/sessions/registerLink.ts) opens the
// page at its subject, class and block, over the remembered choice (the block over the current term); an id that isn't offered falls back as usual. Once
// the first render has read them (here and the page's week), the link's parameters are dropped without a new history
// entry, so a reload after changing the picks keeps the new ones.
function useRegisterLink() {
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (!REGISTER_LINK_KEYS.some((k) => params.has(k))) return;
    const rest = new URLSearchParams(params);
    for (const k of REGISTER_LINK_KEYS) rest.delete(k);
    setParams(rest, { replace: true });
  }, [params, setParams]);
  // With no filter, the value comes from the link only (the time block is not remembered between visits).
  return (key: string, filter?: string) =>
    params.get(key) || (filter ? getPersistedFilter(FILTER_PAGE, filter) : '');
}
