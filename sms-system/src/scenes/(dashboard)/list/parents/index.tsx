import { useMemo } from "react";
import FormModal from "@/components/FormModal";
import AccountStatusToggle from "@/components/AccountStatusToggle";
import SessionResetButton from "@/components/SessionResetButton";
import InactiveBadge from "@/components/InactiveBadge";
import PeopleFilterBar from "@/components/PeopleFilterBar";
import TourButton from "@/components/TourButton";
import { PEOPLE_TOURS, rowTourId } from "@/lib/peopleTourSteps";
import AddPersonLink from "@/components/AddPersonLink";
import { loginLinkState, toMillis, type LoginLinkState } from "@/lib/loginLinkStatus";
import { canManage } from "@/lib/roleCapabilities";
import { useAuth } from "@/lib/AuthContext";
import { openRequestFor, useOpenPasswordRequests } from "@/hooks/useOpenPasswordRequests";
import PasswordRequestBadge from "@/components/PasswordRequestBadge";
import { useInstitutionUsers } from "@/hooks/useInstitutionUsers";
import { usePeopleListFilters } from "@/hooks/usePeopleListFilters";
import Pagination from "@/components/Pagination";
import Table from "@/components/Table";
import { parentsData, USE_MOCK } from "@/lib/data";
import { filterByInstitution, PAGE_SIZE } from "@/lib/utils";
import { formatPhoneForDisplay } from "@/lib/phone";

type Parent = {
  id: string;
  uid: string;
  firstName?: string;
  lastName?: string;
  name: string;
  email?: string;
  students: string[];
  phone: string;
  address: string;
  gender?: string;
  institutionId?: string;
  status?: string;
  // For the Signed in filter only: parents are never emailed a sign-in link (ISSUES_AND_GAPS #54), so no badge.
  loginState?: LoginLinkState;
};

const columns = [
  {
    header: "Name",
    accessor: "info",
  },
  {
    header: "Student Names",
    accessor: "students",
    className: "hidden md:table-cell",
  },
  {
    header: "Gender",
    accessor: "gender",
    className: "hidden md:table-cell",
  },
  {
    header: "Phone",
    accessor: "phone",
    className: "hidden lg:table-cell",
  },
  {
    header: "Address",
    accessor: "address",
    className: "hidden lg:table-cell",
  },
  {
    header: "Actions",
    accessor: "action",
  },
];

const ParentListPage = () => {
  const { role, institutionId } = useAuth();
  // Open forgot-password requests, for the badge under each name (admins and spectators, switch open).
  const openRequests = useOpenPasswordRequests();
  const { data: allUsers, isLoading: loading } = useInstitutionUsers();
  const liveParents = useMemo<Parent[]>(
    () =>
      (allUsers ?? [])
        .filter((u) => u.role === "parent")
        .map((u) => ({
          id: u.id,
          uid: u.id,
          firstName: u.firstName as string | undefined,
          lastName: u.lastName as string | undefined,
          name: (u.name as string) ?? "—",
          email: u.email as string | undefined,
          students: [],
          phone: (u.phone as string) ?? "—",
          address: (u.address as string) ?? "—",
          gender: (u.gender as string | null | undefined) ?? undefined,
          institutionId: u.institutionId as string,
          status: u.status as string | undefined,
          loginState: loginLinkState({
            mustChangePassword: u.mustChangePassword as boolean | undefined,
            emailedAtMs: toMillis(u.credentialsEmailedAt),
          }) ?? undefined,
        })),
    [allUsers],
  );

  const allParents: Parent[] = USE_MOCK ? (parentsData as unknown as Parent[]) : liveParents;
  const institutionFiltered = filterByInstitution(allParents, USE_MOCK ? null : institutionId);

  // Search, Gender, Signed in (admins) and the first letter, stacked; remembered for the session
  // (hooks/usePeopleListFilters.ts). A parent's gender is optional, so "Not recorded" is common. A super admin's
  // list is empty (institution "*"), so the new filters are not offered there (P8).
  const isAdmin = canManage(role);
  const newFilters = role !== "super_admin";
  const show = { gender: newFilters, signIn: isAdmin && newFilters, letters: newFilters };
  const list = usePeopleListFilters<Parent>({ page: "parents", rows: institutionFiltered, show });
  const { filteredData, paginatedData, page, setPage } = list;
  // "Take a tour" once the list has a row to point at (lib/peopleTourSteps.ts); never on a super admin's empty list.
  const showTour = newFilters && !loading && paginatedData.length > 0;

  const renderRow = (item: Parent) => (
    <tr
      key={item.id}
      id={rowTourId(item.id, paginatedData)}
      className="border-b border-gray-200 dark:border-gray-700 even:bg-slate-50 dark:even:bg-gray-800/60 text-sm hover:bg-lamaPurpleLight dark:hover:bg-gray-800"
    >
      <td className="flex items-center gap-4 p-4">
        <div className="flex flex-col">
          <h3 className="font-semibold">{item.name}</h3>
          <p className="text-xs text-gray-500">{item?.email}</p>
          <InactiveBadge status={item.status} />
          <PasswordRequestBadge state={openRequestFor(openRequests, item.email)} />
        </div>
      </td>
      <td className="hidden md:table-cell">{item.students.join(",") || "—"}</td>
      <td className="hidden md:table-cell">{item.gender || "—"}</td>
      {/* lg, as the Phone and Address headers are, so no cell sits under the wrong header between md and lg. */}
      <td className="hidden lg:table-cell">{formatPhoneForDisplay(item.phone)}</td>
      <td className="hidden lg:table-cell">{item.address}</td>
      <td>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <>
              <FormModal table="parent" type="update" data={item} />
              <AccountStatusToggle uid={item.uid} name={item.name} status={item.status} institutionId={item.institutionId} />
              <SessionResetButton uid={item.uid} name={item.name} institutionId={item.institutionId} />
            </>
          )}
        </div>
      </td>
    </tr>
  );

  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded-md flex-1 m-4">
      {/* TOP */}
      <PeopleFilterBar
        list={list}
        heading="All Parents"
        singular="parent"
        plural="parents"
        loading={loading}
        show={show}
        tour={showTour && <TourButton tour={PEOPLE_TOURS.parents} />}
        action={isAdmin && <AddPersonLink state={{ initialRole: "parent" }} label="Add new parent" />}
      />
      {/* LIST */}
      <Table columns={columns} renderRow={renderRow} data={paginatedData} loading={loading} />
      {/* PAGINATION */}
      <Pagination total={filteredData.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  );
};

export default ParentListPage;
