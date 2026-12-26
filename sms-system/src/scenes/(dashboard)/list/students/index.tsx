import { classIdsOf, type ClassMembership } from "@/lib/studentClasses";
import { useMemo } from "react";
import FormModal from "@/components/FormModal";
import AccountStatusToggle from "@/components/AccountStatusToggle";
import SessionResetButton from "@/components/SessionResetButton";
import SendLoginEmailButton from "@/components/SendLoginEmailButton";
import { usePagePhotos } from "@/hooks/usePagePhotos";
import { PersonCell, ViewDetailsLink } from "@/components/PersonListParts";
import DeleteUserButton from "@/components/DeleteUserButton";
import FilterSelect from "@/components/FilterSelect";
import PeopleFilterBar from "@/components/PeopleFilterBar";
import TourButton from "@/components/TourButton";
import { PEOPLE_TOURS, rowTourId } from "@/lib/peopleTourSteps";
import AddPersonLink from "@/components/AddPersonLink";
import { NONE, filterStudentsByClass } from "@/lib/listFilters";
import { sortByNameNatural } from "@/lib/sortByName";
import { loginLinkState, toMillis, type LoginLinkState } from "@/lib/loginLinkStatus";
import { canManage } from "@/lib/roleCapabilities";
import { useAuth } from "@/lib/AuthContext";
import { openRequestFor, useOpenPasswordRequests, type OpenRequestState } from "@/hooks/useOpenPasswordRequests";
import { useInstitutionUsers } from "@/hooks/useInstitutionUsers";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useActiveClasses } from "@/hooks/useActiveClasses";
import { usePeopleListFilters } from "@/hooks/usePeopleListFilters";
import Pagination from "@/components/Pagination";
import Table from "@/components/Table";
import { studentsData, USE_MOCK } from "@/lib/data";
import { filterByInstitution, PAGE_SIZE } from "@/lib/utils";

type Student = {
  id: string;
  uid: string;
  studentId: string;
  firstName: string;
  lastName: string;
  name: string;
  email?: string;
  photo: string;
  phone?: string;
  // Carried so the edit form opens with them (they were missing, so an edit
  // blanked both) and so its audit entry can tell whether they changed.
  phone2?: string;
  idNumber?: string;
  grade: number;
  class: string;
  classId?: string;
  // Every class (home first) and the subjects chosen per extra class; the edit form opens with them.
  classIds?: string[];
  // JSON text, because the edit form's row type only holds strings, numbers and string lists.
  classSubjects?: string;
  address: string;
  gender?: string;
  institutionId?: string;
  dateOfBirth?: string;
  institutionStudentId?: string;
  houseId?: string;
  status?: string;
  loginState?: LoginLinkState;
  passwordRequest?: OpenRequestState;
  emailedAtMs?: number;
};

const columns = [
  {
    header: "Name",
    accessor: "info",
  },
  {
    header: "Grade",
    accessor: "grade",
    className: "hidden md:table-cell",
  },
  {
    header: "Gender",
    accessor: "gender",
    className: "hidden md:table-cell",
  },
  {
    header: "Actions",
    accessor: "action",
  },
];

// How the shared photo loader (hooks/usePagePhotos.ts) reads a row.
const rowUserId = (s: Student) => s.uid;
const rowInstitutionId = (s: Student) => s.institutionId;

const StudentListPage = () => {
  const { role, institutionId } = useAuth();
  // Open forgot-password requests, for the badge under each name (admins and spectators, switch open).
  const openRequests = useOpenPasswordRequests();
  const { data: allUsers, isLoading: loading } = useInstitutionUsers();
  const { data: liveClasses = [] } = useInstitutionClasses();
  const activeOf = useActiveClasses();
  // classId → { name, grade }
  const classInfoById = useMemo(
    () => Object.fromEntries(liveClasses.map((c) => [c.id, { name: c.name, grade: c.grade }])),
    [liveClasses],
  );
  const liveStudents = useMemo<Student[]>(
    () =>
      (allUsers ?? [])
        .filter((u) => u.role === "student")
        .map((u) => ({
          id: u.id,
          uid: u.id,
          studentId: (u.institutionStudentId as string) || u.id,
          firstName: (u.firstName as string) ?? "",
          lastName: (u.lastName as string) ?? "",
          name: (u.name as string) ?? "—",
          email: u.email as string | undefined,
          photo: "/avatar.png",
          phone: u.phone as string | undefined,
          phone2: u.phone2 as string | undefined,
          idNumber: u.idNumber as string | undefined,
          grade: 0,
          class: (u.classId as string) ?? "—",
          classId: u.classId as string | undefined,
          classIds: classIdsOf(u as ClassMembership),
          classSubjects: u.classSubjects ? JSON.stringify(u.classSubjects) : undefined,
          address: (u.address as string) ?? "—",
          gender: u.gender as string | undefined,
          institutionId: u.institutionId as string,
          dateOfBirth: u.dateOfBirth as string | undefined,
          institutionStudentId: u.institutionStudentId as string | undefined,
          houseId: u.houseId as string | undefined,
          status: u.status as string | undefined,
          loginState: loginLinkState({
            mustChangePassword: u.mustChangePassword as boolean | undefined,
            emailedAtMs: toMillis(u.credentialsEmailedAt),
          }) ?? undefined,
          emailedAtMs: toMillis(u.credentialsEmailedAt) ?? undefined,
          passwordRequest: openRequestFor(openRequests, u.email),
        })),
    [allUsers, openRequests],
  );

  const allStudents: Student[] = USE_MOCK ? (studentsData as unknown as Student[]) : liveStudents;
  const institutionFiltered = filterByInstitution(allStudents, USE_MOCK ? null : institutionId);

  // Search, Class, Gender, Signed in (admins) and the first letter, stacked; remembered for the session
  // (hooks/usePeopleListFilters.ts). A super admin's list is empty (institution "*"), so the new filters
  // are not offered there (PEOPLE_LIST_FILTERS_SPEC.md, P8).
  const isAdmin = canManage(role);
  const newFilters = role !== "super_admin";
  const show = { gender: newFilters, signIn: isAdmin && newFilters, letters: newFilters };
  const classIds = useMemo(() => (liveClasses.length === 0 ? null : liveClasses.map((c) => c.id)), [liveClasses]);
  const extra = useMemo(() => ({ key: "class", validIds: classIds, apply: filterStudentsByClass }), [classIds]);
  const list = usePeopleListFilters<Student>({ page: "students", rows: institutionFiltered, extra, show });
  const { filteredData, paginatedData, page, setPage } = list;
  // The Class menu lists the classes running now (the active time blocks, or the current term's year; TL8, TL27) and
  // keeps the chosen one; a remembered choice of any class still filters (validIds above).
  const classOptions = useMemo(
    () =>
      sortByNameNatural(activeOf(liveClasses, [list.extra]), (c) => c.name).map((c) => ({ value: c.id, label: c.name })),
    [activeOf, liveClasses, list.extra],
  );
  // "Take a tour" once the list has a row to point at (lib/peopleTourSteps.ts); never on a super admin's empty list.
  const showTour = newFilters && !loading && paginatedData.length > 0;

  const { photoCache, refreshPhoto } = usePagePhotos(paginatedData, rowUserId, rowInstitutionId, allUsers);

  const renderRow = (item: Student) => {
    // classInfoById resolves the live-fetched grade; falls back to the
    // item's own grade (0 until the classes snapshot loads in live mode,
    // or the mock data's baked-in value).
    const classInfo = item.classId ? classInfoById[item.classId] : undefined;
    const displayGrade = classInfo?.grade ?? item.grade;
    // Mock mode keeps its existing baked-in stock photo (item.photo);
    // live mode uses the bounded per-page fetch below instead of the
    // hardcoded "/avatar.png" placeholder those rows used to carry.
    const photoSrc = USE_MOCK ? item.photo : photoCache[item.uid];

    return (
    <tr
      key={item.id}
      id={rowTourId(item.id, paginatedData)}
      className="border-b border-gray-200 dark:border-gray-700 even:bg-slate-50 dark:even:bg-gray-800/60 text-sm hover:bg-lamaPurpleLight dark:hover:bg-gray-800"
    >
      <PersonCell person={item} photoSrc={photoSrc} />
      <td className="hidden md:table-cell">{displayGrade || "—"}</td>
      <td className="hidden md:table-cell">{item.gender ?? "—"}</td>
      <td>
        <div className="flex items-center gap-2">
          <ViewDetailsLink to={`/dashboard/list/students/${item.id}`} name={item.name} />
          {isAdmin && (
            <>
              <FormModal table="student" type="update" data={item} onClose={() => refreshPhoto(item.uid, item.institutionId)} />
              <AccountStatusToggle uid={item.uid} name={item.name} status={item.status} institutionId={item.institutionId} student />
              <SessionResetButton uid={item.uid} name={item.name} institutionId={item.institutionId} />
              <SendLoginEmailButton uid={item.uid} name={item.name} institutionId={item.institutionId} />
              <DeleteUserButton uid={item.uid} name={item.name} role="student" institutionId={item.institutionId} />
            </>
          )}
        </div>
      </td>
    </tr>
    );
  };

  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded-md flex-1 m-4">
      {/* TOP */}
      <PeopleFilterBar
        list={list}
        heading="All Students"
        singular="student"
        plural="students"
        loading={loading}
        show={show}
        tour={showTour && <TourButton tour={PEOPLE_TOURS.students} />}
        extra={
          <FilterSelect
            label="Class"
            allLabel="All classes"
            noneOption={{ value: NONE, label: "No class" }}
            options={classOptions}
            value={list.extra}
            onChange={list.setExtra}
          />
        }
        action={isAdmin && <AddPersonLink state={{ initialRole: "student" }} label="Add new student" />}
      />
      {/* LIST */}
      <Table columns={columns} renderRow={renderRow} data={paginatedData} loading={loading} />
      {/* PAGINATION */}
      <Pagination total={filteredData.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  );
};

export default StudentListPage;
