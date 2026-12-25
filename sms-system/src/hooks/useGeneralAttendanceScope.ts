import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { useInstitutionAcademicCalendar } from '@/hooks/useInstitutionAcademicCalendar';
import { useSeniorTeacherProfile } from '@/hooks/useSeniorTeacherProfile';
import { useInstitutionClasses } from '@/hooks/useInstitutionClasses';
import { getPersistedFilter, setPersistedFilter } from '@/lib/filterPersistence';
import { useLinkedScope } from '@/hooks/useLinkedScope';
import { useRegisterBlock } from '@/hooks/useRegisterBlock';

const FILTER_PAGE = 'general_attendance';

// Which class, time block, academic year and term the General Attendance Register is showing: the admin's pickers
// (the class restored from the last selection this session; the time block starting on the app-wide current term), a
// senior teacher's homeroom class and the one time block it belongs to, and the term's non-school days. The Class list
// follows the term (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL11): the chosen block in a custom calendar, the active
// term's academic year otherwise.
export function useGeneralAttendanceScope() {
  const { role, institution } = useAuth();
  const {
    activeYear, activeTerm, nonSchoolDays,
    activeTimeBlocks, nonSchoolDaysByTermId,
    loading: calLoading, timedOut: calTimedOut,
  } = useInstitutionAcademicCalendar();
  const { assignedClassId, assignedClassName, loading: profileLoading } = useSeniorTeacherProfile();
  const isCustomMode = institution?.calendarMode === 'custom';

  // Class selector (admin/super_admin) — initial value restored from the last
  // selection made this session (cleared on logout), per DEV_NOTES Item 6.1.
  const { data: classes = [], isSuccess: classesLoaded } = useInstitutionClasses();

  // ── Time Block selector (§3.2, custom-mode admin/super_admin path only) ──
  // A senior_teacher's assigned class already ties them to exactly one time
  // block via the class's own termId — no picker needed for that role; see
  // resolvedBlock below. For admin/super_admin, this scopes which classes the
  // class selector below even shows, since classes across concurrently active
  // time blocks would otherwise be shown all mixed together.
  const { selectedBlock, setSelectedBlockTermId } = useRegisterBlock(activeTimeBlocks);

  const [selectedClassId, setSelectedClassId] = useState<string>(() => getPersistedFilter(FILTER_PAGE, 'selectedClassId'));

  useEffect(() => {
    setPersistedFilter(FILTER_PAGE, 'selectedClassId', selectedClassId);
  }, [selectedClassId]);

  // The Class list follows the term. A class that no longer fits (deleted since the last session, or of another block
  // or year) is dropped, or replaced by the only class left, once the classes and the calendar have loaded.
  const { classOptions: scopedClasses } = useLinkedScope({
    classes,
    termId: (isCustomMode ? selectedBlock?.term.id : activeTerm?.id) ?? '',
    classId: selectedClassId,
    setClassId: setSelectedClassId,
    ready: role !== 'senior_teacher' && classesLoaded && !calLoading,
  });
  const selectedClass = scopedClasses.find((c) => c.id === selectedClassId);

  // A senior_teacher's own time block, resolved from their assigned class's
  // termId rather than any picker — always exactly one, unambiguous.
  const assignedClassDoc = role === 'senior_teacher' ? classes.find((c) => c.id === assignedClassId) : undefined;
  const resolvedBlock = !isCustomMode
    ? null
    : role === 'senior_teacher'
    ? activeTimeBlocks.find((b) => b.term.id === assignedClassDoc?.termId) ?? null
    : selectedBlock;

  const effectiveYear = isCustomMode ? resolvedBlock?.year ?? null : activeYear;
  const effectiveTerm = isCustomMode ? resolvedBlock?.term ?? null : activeTerm;
  // Memoized (not a bare fallback-to-[] expression) so its identity is stable
  // whenever the underlying data doesn't change — otherwise the `[]` fallback
  // below would be a fresh array every render, and schoolDays' own useMemo
  // (keyed on this) would never actually memoize anything for custom mode.
  const effectiveNonSchoolDays = useMemo(
    () => (isCustomMode ? (effectiveTerm ? nonSchoolDaysByTermId[effectiveTerm.id] ?? [] : []) : nonSchoolDays),
    [isCustomMode, effectiveTerm, nonSchoolDaysByTermId, nonSchoolDays],
  );

  // ── Set effective class ID ──
  const effectiveClassId = role === 'senior_teacher' ? (assignedClassId ?? '') : selectedClassId;
  const effectiveClassName =
    role === 'senior_teacher'
      ? (assignedClassName ?? '')
      : (selectedClass?.name ?? '');

  return {
    isCustomMode,
    activeTimeBlocks,
    selectedBlock,
    setSelectedBlockTermId,
    resolvedBlock,
    scopedClasses,
    selectedClassId,
    setSelectedClassId,
    assignedClassId,
    effectiveYear,
    effectiveTerm,
    effectiveNonSchoolDays,
    effectiveClassId,
    effectiveClassName,
    calLoading,
    calTimedOut,
    profileLoading,
  };
}
