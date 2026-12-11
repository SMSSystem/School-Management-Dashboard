import Announcements from "@/components/Announcements";
import { MyWeekCard } from "@/scenes/(dashboard)/schedule/DashboardWeek";
import NoDepartmentNotice from "@/components/NoDepartmentNotice";
import CardErrorBoundary from "@/components/CardErrorBoundary";

const RegularTeacherPage = () => {
  return (
    <div className="p-4 grid grid-cols-12 gap-4">
      {/* NO-DEPARTMENT NOTICE — renders nothing unless this teacher has none */}
      <CardErrorBoundary>
        <NoDepartmentNotice className="col-span-12" />
      </CardErrorBoundary>

      {/* SCHEDULE — full width */}
      <MyWeekCard />

      {/* ANNOUNCEMENTS — full width */}
      <div className="col-span-12">
        <CardErrorBoundary>
          <Announcements />
        </CardErrorBoundary>
      </div>
    </div>
  );
};

export default RegularTeacherPage;
