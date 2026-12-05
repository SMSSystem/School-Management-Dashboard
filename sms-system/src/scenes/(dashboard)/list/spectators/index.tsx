import AccountStatusToggle from "@/components/AccountStatusToggle";
import SessionResetButton from "@/components/SessionResetButton";
import InactiveBadge from "@/components/InactiveBadge";
import SignedInBadge from "@/components/SignedInBadge";
import Pagination from "@/components/Pagination";
import PeopleFilterBar from "@/components/PeopleFilterBar";
import TourButton from "@/components/TourButton";
import { PEOPLE_TOURS, rowTourId } from "@/lib/peopleTourSteps";
import AddPersonLink from "@/components/AddPersonLink";
import Table from "@/components/Table";
import { useAuth } from "@/lib/AuthContext";
import { openRequestFor, useOpenPasswordRequests } from "@/hooks/useOpenPasswordRequests";
import PasswordRequestBadge from "@/components/PasswordRequestBadge";
import { useSpectators, type SpectatorRow } from "@/hooks/useSpectators";
import { usePeopleListFilters } from "@/hooks/usePeopleListFilters";
import { PAGE_SIZE } from "@/lib/utils";
import { formatPhoneForDisplay } from "@/lib/phone";

// The read-only role's accounts (docs/miscellaneous-specs/SPECTATOR_ROLE_SPEC.md,
// Phase 5). An institution admin manages their own institution's spectators; a
// super admin sees every institution's, with an Institution column. The only
// actions are the ones that already exist for every other account: deactivate
// or reactivate, and clear a stuck sign-in session. Spectators are never emailed a sign-in link (security
// report S-01); each row shows instead whether they have signed in yet. There is no edit form yet.

const baseColumns = [
  { header: "Name", accessor: "info" },
  { header: "Gender", accessor: "gender", className: "hidden md:table-cell" },
  { header: "Phone", accessor: "phone", className: "hidden lg:table-cell" },
  { header: "Actions", accessor: "action" },
];
const institutionColumn = {
  header: "Institution",
  accessor: "institutionName",
  className: "hidden md:table-cell",
};

const SpectatorListPage = () => {
  const { role } = useAuth();
  // Open forgot-password requests, for the badge under each name (admins and spectators, switch open).
  const openRequests = useOpenPasswordRequests();
  const isSuper = role === "super_admin";
  const { spectators, loading } = useSpectators();
  // Search, Gender, Signed in and the first letter, stacked; remembered for the session
  // (hooks/usePeopleListFilters.ts). Only admins reach this page, so Signed in is always offered. A spectator's
  // gender is optional and set only on Create Account, so "Not recorded" is common.
  const show = { gender: true, signIn: true, letters: true };
  const list = usePeopleListFilters({ page: "spectators", rows: spectators, show });
  const { filteredData, paginatedData, page, setPage } = list;
  // "Take a tour" once the list has a row to point at (lib/peopleTourSteps.ts). A super admin gets one here too: unlike
  // their Students, Teachers and Parents lists, Spectators is not empty for them.
  const showTour = !loading && paginatedData.length > 0;

  const columns = isSuper
    ? [baseColumns[0], institutionColumn, ...baseColumns.slice(1)]
    : baseColumns;

  const renderRow = (item: SpectatorRow) => (
    <tr
      key={item.id}
      id={rowTourId(item.id, paginatedData)}
      className="border-b border-gray-200 dark:border-gray-700 even:bg-slate-50 dark:even:bg-gray-800/60 text-sm hover:bg-lamaPurpleLight dark:hover:bg-gray-800"
    >
      <td className="flex items-center gap-4 p-4">
        <div className="flex flex-col">
          <h3 className="font-semibold">{item.name}</h3>
          <p className="text-xs text-gray-500">{item.email}</p>
          <InactiveBadge status={item.status} />
          <SignedInBadge mustChangePassword={item.mustChangePassword} />
          <PasswordRequestBadge state={openRequestFor(openRequests, item.email)} />
        </div>
      </td>
      {isSuper && (
        <td className="hidden md:table-cell">{item.institutionName || "—"}</td>
      )}
      <td className="hidden md:table-cell">{item.gender || "—"}</td>
      <td className="hidden lg:table-cell">
        {formatPhoneForDisplay(item.phone)}
      </td>
      <td>
        <div className="flex items-center gap-2">
          <AccountStatusToggle
            uid={item.id}
            name={item.name}
            status={item.status}
            institutionId={item.institutionId}
          />
          <SessionResetButton
            uid={item.id}
            name={item.name}
            institutionId={item.institutionId}
          />
        </div>
      </td>
    </tr>
  );

  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded-md flex-1 m-4">
      {/* TOP */}
      <PeopleFilterBar
        list={list}
        heading="All Spectators"
        singular="spectator"
        plural="spectators"
        loading={loading}
        show={show}
        tour={showTour && <TourButton tour={PEOPLE_TOURS.spectators} />}
        action={<AddPersonLink state={{ initialRole: "spectator" }} label="Add new spectator" />}
      />
      <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
        A spectator can view everything an administrator can, including personal
        details, but cannot change anything.
      </p>
      {/* LIST */}
      <Table
        columns={columns}
        renderRow={renderRow}
        data={paginatedData}
        loading={loading}
      />
      {/* PAGINATION */}
      <Pagination
        total={filteredData.length}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
      />
    </div>
  );
};

export default SpectatorListPage;
