import { useEffect, useState } from "react";
import { getDocs, query, where } from "firebase/firestore";
import Announcements from "@/components/Announcements";
import BigCalendar from "@/components/BigCalender";
import EventCalendar from "@/components/EventCalendar";
import MonthCalendar from "@/components/MonthCalendar";
import { useDaysOff } from "@/hooks/useDaysOff";
import NoDepartmentNotice from "@/components/NoDepartmentNotice";
import SeniorTeacherKPIs from "@/components/SeniorTeacherKPIs";
import SeniorTeacherQuickActions from "@/components/SeniorTeacherQuickActions";
import CardErrorBoundary from "@/components/CardErrorBoundary";
import { useAuth } from "@/lib/AuthContext";
import { USE_MOCK } from "@/lib/data";
import { institutionCollection } from "@/lib/paths";
import { useSeniorTeacherProfile } from "@/hooks/useSeniorTeacherProfile";
import { useInstitutionAcademicCalendar } from "@/hooks/useInstitutionAcademicCalendar";
import { isSessionWindowClosed } from "@/lib/attendanceWindows";
import { isRegisterDay } from "@/lib/overdueRegisterLogic";
import { fetchInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { todayIso } from "@/lib/isoDate";

type OverdueSlot = { session: "AM" | "PM"; label: string };

// The homeroom class's overdue general registers for today, for the banner. Waits for the calendar, and reads
// today's registers only on a register day of the class's own term or time block.
function useHomeroomOverdueSlots(institutionId: string | null | undefined, assignedClassId: string | null | undefined) {
  const { activeYear, activeTerm, nonSchoolDays, activeTimeBlocks, nonSchoolDaysByTermId, loading } =
    useInstitutionAcademicCalendar();
  const [overdueSlots, setOverdueSlots] = useState<OverdueSlot[]>([]);

  useEffect(() => {
    if (USE_MOCK || !institutionId || !assignedClassId || loading) return;
    const today = todayIso();
    const calendar = { activeYear, activeTerm, nonSchoolDays, activeTimeBlocks, nonSchoolDaysByTermId };
    let cancelled = false;
    // Only a school day of the class's own term or time block takes a register (PUBLIC_HOLIDAYS_SPEC.md 8, V-4);
    // on any other day nothing is read. The class list is the cached reference query.
    fetchInstitutionClasses(institutionId).then((classes) => {
      if (cancelled) return null;
      if (!isRegisterDay(calendar, classes, assignedClassId, today)) {
        setOverdueSlots([]);
        return null;
      }
      return getDocs(
        query(
          institutionCollection(institutionId, "generalAttendance"),
          where("classId", "==", assignedClassId),
          where("date", "==", today),
        )
      );
    }).then((snap) => {
      if (!snap || cancelled) return;
      const sessions = ["AM", "PM"] as const;
      const overdue: OverdueSlot[] = [];
      for (const session of sessions) {
        if (!isSessionWindowClosed(session)) continue;
        const saved = snap.docs.some((d) => d.data().session === session && d.data().submittedAt);
        if (!saved) overdue.push({ session, label: `${session} register` });
      }
      setOverdueSlots(overdue);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [institutionId, assignedClassId, loading, activeYear, activeTerm, nonSchoolDays, activeTimeBlocks, nonSchoolDaysByTermId]);

  return overdueSlots;
}

const SeniorTeacherPage = () => {
  const { institutionId } = useAuth();
  const { assignedClassId } = useSeniorTeacherProfile();
  const daysOff = useDaysOff();
  const overdueSlots = useHomeroomOverdueSlots(institutionId, assignedClassId);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  return (
    <div className="p-4 grid grid-cols-12 gap-4">
      {/* NO-DEPARTMENT NOTICE — renders nothing unless this teacher has none */}
      <CardErrorBoundary>
        <NoDepartmentNotice className="col-span-12" />
      </CardErrorBoundary>

      {/* OVERDUE REGISTER ALERT */}
      {!bannerDismissed && overdueSlots.length > 0 && (
        <div className="col-span-12">
          <div className="flex items-center justify-between rounded-md bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-700 px-4 py-2.5 text-sm text-orange-800 dark:text-orange-300">
            <span>
              <span className="font-medium">
                {overdueSlots.map((s) => s.label).join(" and ")} overdue today.
              </span>{" "}
              <a href="/dashboard/attendance/general" className="underline">Submit now →</a>
            </span>
            <button
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss"
              className="ml-4 text-orange-500 hover:text-orange-700 dark:text-orange-400 dark:hover:text-orange-200 text-base leading-none"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* KPI STRIP */}
      <CardErrorBoundary>
        <SeniorTeacherKPIs />
      </CardErrorBoundary>

      {/* SCHEDULE — full width */}
      <div className="col-span-12">
        <div className="bg-white dark:bg-gray-800 p-4 rounded-md h-[stretch] min-h-min">
          <h1 className="text-xl font-semibold">Schedule</h1>
          <CardErrorBoundary>
            <BigCalendar />
          </CardErrorBoundary>
        </div>
      </div>

      {/* MINI CALENDAR + EVENTS */}
      <div className="col-span-12 lg:col-span-6">
        <CardErrorBoundary>
          <MonthCalendar daysOff={daysOff} />
        </CardErrorBoundary>
      </div>
      <div className="col-span-12 lg:col-span-6">
        <CardErrorBoundary>
          <EventCalendar />
        </CardErrorBoundary>
      </div>

      {/* QUICK ACTIONS — full width */}
      <div className="col-span-12">
        <CardErrorBoundary>
          <SeniorTeacherQuickActions />
        </CardErrorBoundary>
      </div>

      {/* ANNOUNCEMENTS — full width */}
      <div className="col-span-12 min-h-[200px]">
        <CardErrorBoundary>
          <Announcements />
        </CardErrorBoundary>
      </div>
    </div>
  );
};

export default SeniorTeacherPage;
