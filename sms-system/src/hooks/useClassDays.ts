import { useCallback, useMemo } from 'react';
import { useClassTimetable } from '@/hooks/useClassTimetable';
import { useHomeSessionChanges } from '@/hooks/useHomeSessionChanges';
import { classDatesInRange, isoDate } from '@/lib/nextClass';
import type { ClassMembership } from '@/lib/studentClasses';

// For a calendar's tiles: "does this class have a lesson on this date?". Built
// on the class's cached timetable (useClassTimetable), whose query key is shared:
// on the student dashboard it is the same read as the next-class card's, and on
// the parent dashboard it is the same read the weekly calendar uses (BigCalendar
// in controlled mode), so neither page pays for it twice. Covers the active
// term(s) only: dates outside them simply have no mark, except a session moved or added past their end. Session
// changes (useHomeSessionChanges) take a postponed or cancelled lesson's mark away and mark its new date.
//
// The set is computed once for the active terms' whole extent (not per visible
// month), so paging the calendar never recomputes anything.
export function useClassDays(source: string | ClassMembership | null | undefined): (date: Date) => boolean {
  const { slots, termRanges, nonSchoolRanges } = useClassTimetable(source);
  const { changes, window } = useHomeSessionChanges(source, slots, termRanges, null);

  const days = useMemo(() => {
    if (!slots || slots.length === 0 || !window) return new Set<string>();
    return classDatesInRange(slots, termRanges, nonSchoolRanges, window.start, window.end, changes);
  }, [slots, termRanges, nonSchoolRanges, window, changes]);

  return useCallback((date: Date) => days.has(isoDate(date)), [days]);
}
