import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { onSnapshot } from "firebase/firestore";
import { institutionCollection } from "@/lib/paths";
import FormModal from "@/components/FormModal";
import ViewDetailsButton from "@/components/ViewDetailsButton";
import { useAuth } from "@/lib/AuthContext";
import { onLoadError } from "@/lib/reportError";
import Pagination from "@/components/Pagination";
import Table from "@/components/Table";
import { termsData, USE_MOCK } from "@/lib/data";
import { filterByInstitution, PAGE_SIZE } from "@/lib/utils";
import { useTermOrder } from "@/hooks/useTermOrder";

type Term = {
  id: string;
  name: string;
  institutionId: string;
  startDate: string;
  endDate: string;
  status: "upcoming" | "active" | "completed";
  /** Set on a custom time block's term: its year doc's id. */
  academicYearId?: string;
};

function formatDate(iso: string): string {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'long',
    day: '2-digit',
    year: 'numeric',
  });
}

const columns = [
  {
    header: "Term Name",
    accessor: "name",
  },
  {
    header: "Start Date",
    accessor: "startDate",
    className: "hidden md:table-cell",
  },
  {
    header: "End Date",
    accessor: "endDate",
    className: "hidden md:table-cell",
  },
  {
    header: "Status",
    accessor: "status",
    className: "hidden md:table-cell",
  },
  {
    header: "Actions",
    accessor: "action",
  },
];

const statusLabel: Record<Term["status"], string> = {
  upcoming: "Upcoming",
  active: "Active",
  completed: "Completed",
};

const TermListPage = () => {
  const { role, institutionId, institution } = useAuth();
  // Custom mode (SESSION_CHANGES_SPEC.md SC25, SC26): terms are made as time blocks on the Academic Calendar, so no
  // Create here; a block's Edit and Delete write its year doc, which only institution admins may write.
  const custom = institution?.calendarMode === "custom";
  const mayCreate =
    !custom && (role === "institution_admin" || role === "super_admin");
  const mayChange =
    role === "institution_admin" || (!custom && role === "super_admin");
  const [page, setPage] = useState(1);
  const [liveTerms, setLiveTerms] = useState<Term[]>([]);
  const [loading, setLoading] = useState(!USE_MOCK);
  // The same order every term dropdown uses (lib/termOrder.ts): by start date for a standard calendar,
  // the calendar's concurrent-block order for a custom one.
  const sortTerms = useTermOrder();

  useEffect(() => {
    if (USE_MOCK || !institutionId || institutionId === "*") return;
    const unsubscribe = onSnapshot(
      institutionCollection(institutionId, "terms"),
      (snap) => {
        setLiveTerms(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Term)));
        setLoading(false);
      },
      onLoadError("terms", () => setLoading(false)),
    );
    return unsubscribe;
  }, [institutionId]);

  const allTerms: Term[] = USE_MOCK ? (termsData as unknown as Term[]) : liveTerms;
  // Ordered before the page is sliced, so the order holds across pages.
  const filteredData = useMemo(
    () => sortTerms(filterByInstitution(allTerms, USE_MOCK ? null : institutionId)),
    [sortTerms, allTerms, institutionId],
  );
  const paginatedData = filteredData.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const renderRow = (item: Term) => (
    <tr
      key={item.id}
      className="border-b border-gray-200 dark:border-gray-700 even:bg-slate-50 dark:even:bg-gray-800/60 text-sm hover:bg-lamaPurpleLight dark:hover:bg-gray-800"
    >
      <td className="flex items-center gap-4 p-4">{item.name}</td>
      <td className="hidden md:table-cell">{formatDate(item.startDate)}</td>
      <td className="hidden md:table-cell">{formatDate(item.endDate)}</td>
      <td className="hidden md:table-cell">{statusLabel[item.status]}</td>
      <td>
        <div className="flex items-center gap-2">
          {!USE_MOCK && <ViewDetailsButton to={`/dashboard/list/terms/${item.id}`} name={item.name} />}
          {mayChange && (
            <>
              <FormModal table="term" type="update" data={item} />
              <FormModal table="term" type="delete" id={item.id} data={item} />
            </>
          )}
        </div>
      </td>
    </tr>
  );

  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded-md flex-1 m-4">
      {/* TOP */}
      <div className="flex items-center justify-between">
        <h1 className="hidden md:block text-lg font-semibold">All Terms</h1>
        <div className="flex items-center gap-4">
          {mayCreate && <FormModal table="term" type="create" />}
        </div>
      </div>
      {custom && role === "institution_admin" && (
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
          In this school, terms are made as time blocks: add one on the{" "}
          <Link
            to="/dashboard/academic-calendar"
            title="Open the Academic Calendar to add a time block"
            className="font-medium underline"
          >
            Academic Calendar
          </Link>
          .
        </p>
      )}
      {/* LIST */}
      <Table columns={columns} renderRow={renderRow} data={paginatedData} loading={loading} />
      {/* PAGINATION */}
      <Pagination total={filteredData.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  );
};

export default TermListPage;
