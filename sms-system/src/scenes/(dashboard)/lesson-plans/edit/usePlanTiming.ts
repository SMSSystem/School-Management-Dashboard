import { useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useWeekTimetable } from "@/hooks/useWeekTimetable";
import { useInstitutionAcademicCalendar } from "@/hooks/useInstitutionAcademicCalendar";
import { calendarInputFrom } from "@/lib/schedule/scheduleCalendar";
import { useSessionChanges } from "@/lib/sessionChangesQuery";
import {
  dateWarnings,
  minutesWarning,
  planSessionDays,
  slotChoiceRows,
  slotLabel,
  type DateWarning,
  type PlanSlotDays,
  type PlanTermDays,
} from "@/lib/lessonPlanDates";
import {
  cleanDates,
  totalMinutes,
  type PlanFormValues,
} from "@/lib/lessonPlanForm";

// The editor's timetable slots and its date and timing warnings (LESSON_PLANS_FEATURE_SPEC.md section 5, L4 and L5).
// The slots are this person's in the chosen term, for the chosen subject and classes (one read per slot, cached 10
// minutes, shared with Schedule); the calendar is the cached reference data Schedule uses. The term's session changes
// (SC-D3; the cached query the register and Schedule share) make a moved or added date a session and warn on a
// postponed or cancelled one. Warnings never block saving.

type SlotOption = {
  id: string;
  label: string;
  days: PlanSlotDays["days"];
  duration: number;
};

/** This person's slots for the plan's term, subject and classes, labelled as the plan stores them. */
function useSlotOptions(values: PlanFormValues) {
  const { user } = useAuth();
  const ready = !!user && !!values.termId && !!values.subjectId;
  const { slots, loading } = useWeekTimetable(
    ready ? { by: "teacher", id: user.uid } : null,
    ready ? [values.termId] : [],
  );
  const options = useMemo<SlotOption[]>(
    () =>
      (slots ?? [])
        .filter(
          (s) =>
            s.subjectId === values.subjectId &&
            (values.classIds.length === 0 ||
              values.classIds.includes(s.classId)),
        )
        .map((s) => ({
          id: s.id,
          label: slotLabel(s),
          days: s.days,
          duration: s.duration,
        })),
    [slots, values.subjectId, values.classIds],
  );
  return { options, loading: ready && loading };
}

/** The chosen term's or time block's days, from the school calendar, or just its dates while the calendar loads. */
function useTermDays(
  termId: string,
  termDates?: { start?: string; end?: string },
) {
  const { institution } = useAuth();
  const cal = useInstitutionAcademicCalendar();
  const isCustomMode = institution?.calendarMode === "custom";
  return useMemo<PlanTermDays | undefined>(() => {
    const calendar = calendarInputFrom({
      isCustomMode,
      activeYear: cal.activeYear,
      terms: cal.allTerms ?? [],
      nonSchoolDays: cal.nonSchoolDays,
      activeTimeBlocks: cal.activeTimeBlocks,
      nonSchoolDaysByTermId: cal.nonSchoolDaysByTermId,
    });
    const term = calendar.terms.find((t) => t.id === termId);
    if (term) return term;
    if (!termDates?.start || !termDates.end) return undefined;
    // A term outside the active year: its dates are known, its days are taken as Monday to Friday.
    return {
      start: termDates.start,
      end: termDates.end,
      schoolWeekDays: [1, 2, 3, 4, 5],
      nonSchool: [],
    };
  }, [cal, isCustomMode, termId, termDates?.start, termDates?.end]);
}

/** The plan's moved, added and taken-away sessions, from the chosen term's session changes. */
function usePlanSessions(
  values: PlanFormValues,
  classes: readonly { id: string; name: string }[],
) {
  const { institutionId } = useAuth();
  const { data } = useSessionChanges(
    institutionId,
    values.termId ? [values.termId] : [],
  );
  return useMemo(
    () =>
      planSessionDays(
        data?.changes ?? [],
        values.subjectId,
        values.classIds.map((id) => ({
          id,
          name: classes.find((c) => c.id === id)?.name ?? "",
        })),
      ),
    [data, values.subjectId, values.classIds, classes],
  );
}

export function usePlanTiming(
  values: PlanFormValues,
  termDates?: { start?: string; end?: string },
  /** The saved plan's slot labels by id, for a chosen slot the timetable no longer offers. */
  savedLabels: Readonly<Record<string, string>> = {},
  /** The classes offered, for naming a class in a changed-session warning. */
  classes: readonly { id: string; name: string }[] = [],
) {
  const slots = useSlotOptions(values);
  const term = useTermDays(values.termId, termDates);
  const sessions = usePlanSessions(values, classes);
  const chosen = useMemo(
    () => slots.options.filter((s) => values.slotIds.includes(s.id)),
    [slots.options, values.slotIds],
  );
  const warningsByDate = useMemo(() => {
    const out: Record<string, DateWarning[]> = {};
    for (const iso of cleanDates(values.lessonDates))
      out[iso] = dateWarnings(iso, term, chosen, sessions);
    return out;
  }, [values.lessonDates, term, chosen, sessions]);
  return {
    /** The slots offered, then any chosen slot they no longer include. */
    slotRows: slotChoiceRows(slots.options, values.slotIds, savedLabels),
    slotsLoading: slots.loading,
    /** Each chosen slot's label by id, saved with the plan. */
    slotLabels: Object.fromEntries(slots.options.map((s) => [s.id, s.label])),
    warningsByDate,
    minutesNote: minutesWarning(totalMinutes(values.activities), chosen),
  };
}
