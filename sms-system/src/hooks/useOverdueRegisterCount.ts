import { useEffect, useState } from "react";
import { getDocs, query, where } from "firebase/firestore";
import { institutionCollection } from "@/lib/paths";
import { USE_MOCK } from "@/lib/data";
import { isSessionWindowClosed } from "@/lib/attendanceWindows";
import { countOverdueRegisters, overdueScopeOf } from "@/lib/overdueRegisterLogic";
import { fetchInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { fetchInstitutionSubjects } from "@/lib/subjectsQuery";
import type { useInstitutionAcademicCalendar } from "@/hooks/useInstitutionAcademicCalendar";
import { jamaicaNow, todayIso } from "@/lib/isoDate";
import { splitSessionDocs } from "@/lib/sessions";

type Calendar = Pick<
  ReturnType<typeof useInstitutionAcademicCalendar>,
  "activeYear" | "activeTerm" | "nonSchoolDays" | "activeTimeBlocks" | "nonSchoolDaysByTermId" | "loading"
>;

/**
 * How many register slots are overdue today: general-register sessions (AM/PM) whose window has closed with no
 * submitted register, and, after 15:00, today's subject sessions with none saved. Only school days count, and
 * subjects follow their own meeting pattern (lib/overdueRegisterLogic.ts). In custom mode each class follows its
 * own time block. From 15:00 it also reads today's session changes (two single-field queries, no index, costing only
 * the changes from or to today): a session postponed or cancelled today doesn't count, one moved or added to today
 * does. Read-only: a few cached reads plus today's attendance documents, once the whole calendar has
 * loaded, so a page load reads them once. Shared by the admin and spectator home pages. Returns 0 while loading,
 * in mock mode, with no active term or block, or on any error.
 */
export function useOverdueRegisterCount(institutionId: string | null | undefined, calendar: Calendar): number {
  const [overdueCount, setOverdueCount] = useState(0);
  const { activeYear, activeTerm, nonSchoolDays, activeTimeBlocks, nonSchoolDaysByTermId, loading } = calendar;

  useEffect(() => {
    if (USE_MOCK || !institutionId || loading) return;
    const scopeCalendar = { activeYear, activeTerm, nonSchoolDays, activeTimeBlocks, nonSchoolDaysByTermId };
    if (!overdueScopeOf(scopeCalendar, [])) return;
    const today = todayIso();
    // Subject sessions count only from 15:00, so their reads wait until then, as before.
    const past15 = jamaicaNow().getUTCHours() >= 15;
    // A newer run (the calendar changed) replaces this one's result.
    let cancelled = false;

    (async () => {
      try {
        const changesOn = (field: "originalDate" | "newDate") =>
          getDocs(query(institutionCollection(institutionId, "sessionChanges"), where(field, "==", today)));
        const [allClasses, attSnap, allSubjects, subjectAttSnap, fromToday, toToday] = await Promise.all([
          fetchInstitutionClasses(institutionId),
          getDocs(query(institutionCollection(institutionId, "generalAttendance"), where("date", "==", today))),
          past15 ? fetchInstitutionSubjects(institutionId, null, undefined) : Promise.resolve([]),
          past15
            ? getDocs(query(institutionCollection(institutionId, "subjectAttendance"), where("sessionDate", "==", today)))
            : Promise.resolve(null),
          past15 ? changesOn("originalDate") : Promise.resolve(null),
          past15 ? changesOn("newDate") : Promise.resolve(null),
        ]);
        const { changes } = splitSessionDocs(
          [...(fromToday?.docs ?? []), ...(toToday?.docs ?? [])].map((d) => ({ id: d.id, data: d.data() })),
        );
        const termOfClass = new Map(allClasses.map((c) => [c.id, c.termId]));
        const scopeOf = overdueScopeOf(scopeCalendar, allClasses);
        if (cancelled || !scopeOf) return;

        setOverdueCount(
          countOverdueRegisters({
            today,
            past15,
            sessionClosed: isSessionWindowClosed,
            classIds: allClasses.map((c) => c.id),
            subjects: allSubjects,
            savedGeneral: new Set(
              attSnap.docs
                .filter((d) => d.data().submittedAt)
                .map((d) => `${d.data().classId as string}_${d.data().session as string}`),
            ),
            savedSubject: new Set(
              (subjectAttSnap?.docs ?? []).map((d) => `${d.data().subjectId as string}_${d.data().classId as string}`),
            ),
            scopeOf,
            changes,
            termOf: (classId) => termOfClass.get(classId),
          }),
        );
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [institutionId, loading, activeYear, activeTerm, nonSchoolDays, activeTimeBlocks, nonSchoolDaysByTermId]);

  return overdueCount;
}
