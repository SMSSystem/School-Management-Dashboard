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
import { NONE, filterTeachersBySubject } from "@/lib/listFilters";
import { sortByNameNatural } from "@/lib/sortByName";
import { loginLinkState, toMillis, type LoginLinkState } from "@/lib/loginLinkStatus";
import { canManage } from "@/lib/roleCapabilities";
import { useAuth } from "@/lib/AuthContext";
import { openRequestFor, useOpenPasswordRequests, type OpenRequestState } from "@/hooks/useOpenPasswordRequests";
import { useInstitutionUsers } from "@/hooks/useInstitutionUsers";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useAllInstitutionSubjects } from "@/hooks/useInstitutionSubjects";
import { useInstitutionDepartments } from "@/hooks/useInstitutionDepartments";
import { usePeopleListFilters } from "@/hooks/usePeopleListFilters";
import Pagination from "@/components/Pagination";
import Table from "@/components/Table";
import { teachersData, USE_MOCK } from "@/lib/data";
import { filterByInstitution, PAGE_SIZE } from "@/lib/utils";

type Teacher = {
  id: string;
  firstName?: string;
  name: string;
  email?: string;
  photo: string;
  subjects: string[];
  classes: string[];
  institutionId?: string;
  assignedClassId?: string;
  homeroomRoom?: string;
  homeroomBuilding?: string;
  departmentId?: string;
  gender?: string;
  status?: string;
  userRole?: string;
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
    header: "Subjects",
    accessor: "subjects",
    className: "hidden md:table-cell",
  },
  {
    header: "Homeroom",
    accessor: "classes",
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
const rowUserId = (t: Teacher) => t.id;
const rowInstitutionId = (t: Teacher) => t.institutionId;

const TeacherListPage = () => {
  const { role, institutionId } = useAuth();
  // Open forgot-password requests, for the badge under each name (admins and spectators, switch open).
  const openRequests = useOpenPasswordRequests();
  const { data: allUsers, isLoading: loading } = useInstitutionUsers();
  const { data: liveClasses = [] } = useInstitutionClasses();
  const { data: liveSubjects = [] } = useAllInstitutionSubjects();
  const { data: departments = [] } = useInstitutionDepartments();
  const subjectOptions = useMemo(
    () => sortByNameNatural(liveSubjects, (s) => s.name).map((s) => ({ value: s.id, label: s.name })),
    [liveSubjects],
  );
  // A teacher with no department is invisible to senior teachers' views of
  // their notes and assignments — flag them so an admin can assign one. Only
  // meaningful where the institution has departments to choose from.
  const institutionHasDepartments = departments.length > 0;
  // uid → [subjectName, ...]
  const teacherSubjects = useMemo(() => {
    const map: Record<string, string[]> = {};
    liveSubjects.forEach((s) => {
      (s.teacherIds ?? []).forEach((tid) => {
        if (!map[tid]) map[tid] = [];
        map[tid].push(s.name);
      });
    });
    return map;
  }, [liveSubjects]);
  // classId → className
  const classNameById = useMemo(
    () => Object.fromEntries(liveClasses.map((c) => [c.id, c.name])),
    [liveClasses],
  );
  const liveTeachers = useMemo<Teacher[]>(
    () =>
      (allUsers ?? [])
        .filter((u) => u.role === "senior_teacher" || u.role === "regular_teacher")
        .map((u) => ({
          id: u.id,
          firstName: u.firstName as string | undefined,
          name: (u.name as string) ?? "—",
          email: u.email as string | undefined,
          photo: "/avatar.png",
          subjects: [],
          classes: [],
          institutionId: u.institutionId as string,
          assignedClassId: u.assignedClassId as string | undefined,
          homeroomRoom: u.homeroomRoom as string | undefined,
          homeroomBuilding: u.homeroomBuilding as string | undefined,
          // TeacherForm has written null for "no department"; the type here is string | undefined.
          departmentId: (u.departmentId as string | null | undefined) ?? undefined,
          gender: (u.gender as string | null | undefined) ?? undefined,
          status: u.status as string | undefined,
          userRole: u.role as string,
          loginState: loginLinkState({
            mustChangePassword: u.mustChangePassword as boolean | undefined,
            emailedAtMs: toMillis(u.credentialsEmailedAt),
          }) ?? undefined,
          emailedAtMs: toMillis(u.credentialsEmailedAt) ?? undefined,
          passwordRequest: openRequestFor(openRequests, u.email),
        })),
    [allUsers, openRequests],
  );

  const allTeachers: Teacher[] = USE_MOCK ? (teachersData as unknown as Teacher[]) : liveTeachers;
  const institutionFiltered = filterByInstitution(allTeachers, USE_MOCK ? null : institutionId);

  // Search, Subject, Gender, Signed in (admins) and the first letter, stacked; remembered for the session
  // (hooks/usePeopleListFilters.ts). A teacher's gender is optional, so "Not recorded" is common. A super
  // admin's list is empty (institution "*"), so the new filters are not offered there (P8). A subject matches
  // its assistants too (filterTeachersBySubject).
  const isAdmin = canManage(role);
  const newFilters = role !== "super_admin";
  const show = { gender: newFilters, signIn: isAdmin && newFilters, letters: newFilters };
  const subjectIds = useMemo(() => (liveSubjects.length === 0 ? null : liveSubjects.map((s) => s.id)), [liveSubjects]);
  const extra = useMemo(
    () => ({
      key: "subject",
      validIds: subjectIds,
      apply: (rows: Teacher[], choice: string) => filterTeachersBySubject(rows, liveSubjects, choice),
    }),
    [subjectIds, liveSubjects],
  );
  const list = usePeopleListFilters<Teacher>({ page: "teachers", rows: institutionFiltered, extra, show });
  const { filteredData, paginatedData, page, setPage } = list;
  // "Take a tour" once the list has a row to point at (lib/peopleTourSteps.ts); never on a super admin's empty list.
  const showTour = newFilters && !loading && paginatedData.length > 0;

  const { photoCache, refreshPhoto } = usePagePhotos(paginatedData, rowUserId, rowInstitutionId, allUsers);

  const renderRow = (item: Teacher) => {
    // Mock mode keeps its existing baked-in stock photo (item.photo);
    // live mode uses the bounded per-page fetch above instead of the
    // hardcoded "/avatar.png" placeholder those rows used to carry.
    const photoSrc = USE_MOCK ? item.photo : photoCache[item.id];

    return (
    <tr
      key={item.id}
      id={rowTourId(item.id, paginatedData)}
      className="border-b border-gray-200 dark:border-gray-700 even:bg-slate-50 dark:even:bg-gray-800/60 text-sm hover:bg-lamaPurpleLight dark:hover:bg-gray-800"
    >
      <PersonCell person={item} photoSrc={photoSrc}>
        {!USE_MOCK && institutionHasDepartments && !item.departmentId && (
          <span
            className="mt-1 w-fit rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-900/30 dark:text-amber-200"
            title="Senior teachers can't see this teacher's notes or assignments until a department is assigned."
          >
            No department
          </span>
        )}
      </PersonCell>
      <td className="hidden md:table-cell">
        {(teacherSubjects[item.id] ?? []).join(", ") || "N/A"}
      </td>
      <td className="hidden md:table-cell">
        {item.assignedClassId ? (
          <div className="flex flex-col">
            <span>{classNameById[item.assignedClassId] ?? item.assignedClassId}</span>
            {item.homeroomRoom && (
              <span className="text-xs text-gray-500">
                Room {item.homeroomRoom}
                {item.homeroomBuilding ? `, ${item.homeroomBuilding}` : ""}
              </span>
            )}
          </div>
        ) : (
          "N/A"
        )}
      </td>
      <td className="hidden md:table-cell">{item.gender || "—"}</td>
      <td>
        <div className="flex items-center gap-2">
          <ViewDetailsLink to={`/dashboard/list/teachers/${item.id}`} name={item.name} />
          {isAdmin && (
            <>
              <FormModal table="teacher" type="update" data={item} onClose={() => refreshPhoto(item.id, item.institutionId)} />
              <AccountStatusToggle uid={item.id} name={item.name} status={item.status} institutionId={item.institutionId} />
              <SessionResetButton uid={item.id} name={item.name} institutionId={item.institutionId} />
              <SendLoginEmailButton uid={item.id} name={item.name} institutionId={item.institutionId} />
              {item.userRole && (
                <DeleteUserButton uid={item.id} name={item.name} role={item.userRole} institutionId={item.institutionId} />
              )}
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
        heading="All Teachers"
        singular="teacher"
        plural="teachers"
        loading={loading}
        show={show}
        tour={showTour && <TourButton tour={PEOPLE_TOURS.teachers} />}
        extra={
          <FilterSelect
            label="Subject"
            allLabel="All subjects"
            noneOption={{ value: NONE, label: "No subjects" }}
            options={subjectOptions}
            value={list.extra}
            onChange={list.setExtra}
          />
        }
        action={isAdmin && <AddPersonLink state={{ initialRole: "senior_teacher" }} label="Add new teacher" />}
      />
      {/* LIST */}
      <Table columns={columns} renderRow={renderRow} data={paginatedData} loading={loading} />
      {/* PAGINATION */}
      <Pagination total={filteredData.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  );
};

export default TeacherListPage;
