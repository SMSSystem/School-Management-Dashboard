import { useEffect, useState } from "react";
import { getDocs, query, where } from "firebase/firestore";
import { institutionCollection } from "@/lib/paths";
import { USE_MOCK } from "@/lib/data";
import { isSessionWindowClosed } from "@/lib/attendanceWindows";
import { countOverdueRegisters, type OverdueScope } from "@/lib/overdueRegisterLogic";
import { fetchInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { fetchInstitutionSubjects } from "@/lib/subjectsQuery";
import type { useInstitutionAcademicCalendar } from "@/hooks/useInstitutionAcademicCalendar";
import { jamaicaNow, todayIso } from "@/lib/isoDate";

type Calendar = Pick<
  ReturnType<typeof useInstitutionAcademicCalendar>,
  "activeYear" | "activeTerm" | "nonSchoolDays" | "activeTimeBlocks" | "nonSchoolDaysByTermId"
>;

/**
 * How many register slots are overdue today: general-register sessions (AM/PM) whose window has closed with no
 * submitted register, and, after 15:00, today's subject sessions with none saved. Only school days count, and
 * subjects follow their own meeting pattern (lib/overdueRegisterLogic.ts). In custom mode each class follows its
 * own time block. Read-only: a few cached reads plus today's attendance documents. Shared by the admin and
 * spectator home pages. Returns 0 while loading, in mock mode, with no active term or block, or on any error.
 */
export function useOverdueRegisterCount(institutionId: string | null | undefined, calendar: Calendar): number {
  const [overdueCount, setOverdueCount] = useState(0);
  const { activeYear, activeTerm, nonSchoolDays, activeTimeBlocks, nonSchoolDaysByTermId } = calendar;

  useEffect(() => {
    const academic: OverdueScope | null =
      activeYear && activeTerm
        ? { termStart: activeTerm.startDate, schoolWeekDays: activeYear.schoolWeekDays, nonSchoolDays }
        : null;
    if (USE_MOCK || !institutionId || (!academic && activeTimeBlocks.length === 0)) return;
    const today = todayIso();
    // Subject sessions count only from 15:00, so their reads wait until then, as before.
    const past15 = jamaicaNow().getUTCHours() >= 15;

    (async () => {
      try {
        const [allClasses, attSnap, allSubjects, subjectAttSnap] = await Promise.all([
          fetchInstitutionClasses(institutionId),
          getDocs(query(institutionCollection(institutionId, "generalAttendance"), where("date", "==", today))),
          past15 ? fetchInstitutionSubjects(institutionId, null, undefined) : Promise.resolve([]),
          past15
            ? getDocs(query(institutionCollection(institutionId, "subjectAttendance"), where("sessionDate", "==", today)))
            : Promise.resolve(null),
        ]);

        const termOfClass = new Map(allClasses.map((c) => [c.id, c.termId]));
        const scopeOf = (classId: string): OverdueScope | null => {
          if (academic) return academic;
          const block = activeTimeBlocks.find((b) => b.term.id === termOfClass.get(classId));
          return block
            ? {
                termStart: block.term.startDate,
                schoolWeekDays: block.year.schoolWeekDays,
                nonSchoolDays: nonSchoolDaysByTermId[block.term.id] ?? [],
              }
            : null;
        };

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
          }),
        );
      } catch {
        // ignore
      }
    })();
  }, [institutionId, activeYear, activeTerm, nonSchoolDays, activeTimeBlocks, nonSchoolDaysByTermId]);

  return overdueCount;
}
