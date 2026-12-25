import MonthCalendar from "@/components/MonthCalendar";
import { useDaysOff } from "@/hooks/useDaysOff";
import AdminQuickActions from "@/components/AdminQuickActions";
import { PendingAcademicYearCard } from "@/components/attendance/PendingAcademicYearCard";
import PendingInstitutionProfileCard from "@/components/PendingInstitutionProfileCard";
import AwaitingSignInCard from "@/components/AwaitingSignInCard";
import PendingRegistrationsCard from "@/components/PendingRegistrationsCard";
import PasswordRequestsCard from "@/components/PasswordRequestsCard";
import SubmissionSpaceCard from "@/components/submissionSpace/SubmissionSpaceCard";
import CardErrorBoundary from "@/components/CardErrorBoundary";
import { HomeUngradedReminder } from "@/components/HomeUngradedReminder";
import { HomeTbdReminder } from "@/components/HomeTbdReminder";
import { ChartsRow, HomeCell, MetricCardsRow, OverdueRegisterAlert } from "@/components/StaffHomeSections";
import { useInstitutionAcademicCalendar } from "@/hooks/useInstitutionAcademicCalendar";
import { useOverdueRegisterCount } from "@/hooks/useOverdueRegisterCount";
import { useAuth } from "@/lib/AuthContext";
import { isForgotPasswordOpen } from "@/lib/forgotPasswordSwitch";
import { useForgotPasswordEntry } from "@/hooks/useForgotPasswordSwitch";

const AdminPage = () => {
  const { institutionId } = useAuth();
  const calendar = useInstitutionAcademicCalendar();
  const { draftYear } = calendar;
  const daysOff = useDaysOff();
  const overdueCount = useOverdueRegisterCount(institutionId, calendar);
  // The password requests card appears only while the school's switch is open (one cached read of its directory entry).
  const passwordRequestsOpen = isForgotPasswordOpen(useForgotPasswordEntry(institutionId).data);
  // The bottom row holds three cards, or four while password requests are open (the submission space card, PR E2).
  // Four go two to a row until the screen is wide: at a quarter width on a 1024 px laptop each card is about 170 px.
  const bottomSpan = passwordRequestsOpen ? "lg:col-span-6 xl:col-span-3" : "lg:col-span-4";

  return (
    <div className="p-4 grid grid-cols-12 gap-4">
      {/* PENDING INSTITUTION PROFILE CARD */}
      <div className="col-span-12">
        <CardErrorBoundary>
          <PendingInstitutionProfileCard />
        </CardErrorBoundary>
      </div>

      {/* PENDING ACADEMIC YEAR CARD */}
      {draftYear && (
        <div className="col-span-12">
          <CardErrorBoundary>
            <PendingAcademicYearCard draftYearName={draftYear.name} />
          </CardErrorBoundary>
        </div>
      )}

      {/* UNGRADED-WORK REMINDER — a term's last 14 days only (S28) */}
      <CardErrorBoundary>
        <HomeUngradedReminder />
      </CardErrorBoundary>

      {/* TBD REMINDER — postponed sessions still waiting for a date (session changes SC5) */}
      <CardErrorBoundary>
        <HomeTbdReminder />
      </CardErrorBoundary>

      {/* OVERDUE REGISTER ALERT */}
      <OverdueRegisterAlert count={overdueCount} tour />

      {/* TOP: METRIC CARDS */}
      <MetricCardsRow tour />

      {/* MIDDLE: COUNT + ATTENDANCE */}
      <ChartsRow tour />

      {/* QUICK ACTIONS + CALENDAR */}
      <HomeCell className="col-span-12 lg:col-span-8 h-full">
        <AdminQuickActions />
      </HomeCell>
      <HomeCell className="col-span-12 lg:col-span-4 h-full">
        <MonthCalendar id="tour-home-calendar-card" daysOff={daysOff} />
      </HomeCell>

      {/* AWAITING FIRST SIGN-IN + PENDING REGISTRATIONS + SUBMISSION SPACE (+ PASSWORD REQUESTS while open) */}
      <HomeCell className={`col-span-12 ${bottomSpan} h-full`}>
        <AwaitingSignInCard />
      </HomeCell>
      <HomeCell className={`col-span-12 ${bottomSpan} h-full`}>
        <PendingRegistrationsCard />
      </HomeCell>
      <HomeCell className={`col-span-12 ${bottomSpan} h-full`}>
        <SubmissionSpaceCard />
      </HomeCell>
      {passwordRequestsOpen && (
        <HomeCell className={`col-span-12 ${bottomSpan} h-full`}>
          <PasswordRequestsCard />
        </HomeCell>
      )}
    </div>
  );
};

export default AdminPage;
