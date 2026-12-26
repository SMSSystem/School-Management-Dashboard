import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  collection,
  query,
  where,
  getDocs,
  deleteDoc,
  doc,
  writeBatch,
} from "firebase/firestore";
import { subscribeSnapshot } from "@/lib/sharedSnapshot";
import { db } from "@/lib/firebase";
import FormModal from "@/components/FormModal";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_DANGER_CLS,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from "@/components/dialogStyles";
import { Eye, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { onLoadError } from "@/lib/reportError";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import Pagination from "@/components/Pagination";
import Table from "@/components/Table";
import { PAGE_SIZE } from "@/lib/utils";
import { USE_MOCK } from "@/lib/data";
import { useInstitutionUsers } from "@/hooks/useInstitutionUsers";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useActiveClasses } from "@/hooks/useActiveClasses";
import { classNameMap } from "@/lib/classNames";
import { queryClient } from "@/lib/queryClient";
import { shortList, summariseHouses } from "@/lib/classPopulation";
import GenderBreakdown from "@/components/GenderBreakdown";
import FilterSelect from "@/components/FilterSelect";
import ResultCount from "@/components/ResultCount";
import { housesWithClass, validChoice } from "@/lib/listFilters";
import { getPersistedFilter, setPersistedFilter } from "@/lib/filterPersistence";
import { sortByNameNatural } from "@/lib/sortByName";

type House = {
  id: string;
  name: string;
  description?: string;
  institutionId: string;
};

const columns = [
  { header: "House Name", accessor: "name" },
  { header: "Class", accessor: "classes", className: "hidden md:table-cell" },
  { header: "Students", accessor: "students", className: "hidden md:table-cell" },
  { header: "Actions", accessor: "action" },
];

const HousesListPage = () => {
  const { role, institutionId } = useAuth();
  const [page, setPage] = useState(1);
  const [houses, setHouses] = useState<House[]>([]);
  const [loading, setLoading] = useState(!USE_MOCK);

  // Students per house and the classes they are in. One shared, cached read of
  // the institution's users (also used by the Students/Teachers/Parents lists)
  // replaces the old uncached query per house on every visit.
  const { data: users, isError: usersError } = useInstitutionUsers();
  const { data: classes } = useInstitutionClasses();
  const activeOf = useActiveClasses();
  const houseSummaries = useMemo(
    () => summariseHouses(users, classNameMap(classes)),
    [users, classes],
  );

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleteStudentCount, setDeleteStudentCount] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (USE_MOCK || !institutionId || institutionId === "*") return;
    const unsubscribe = subscribeSnapshot(`houses:${institutionId}`,
      institutionCollection(institutionId, "houses"),
      (snap) => {
        setHouses(snap.docs.map((d) => ({ id: d.id, ...d.data() } as House)));
        setLoading(false);
      },
      onLoadError("houses", () => setLoading(false)),
    );
    return unsubscribe;
  }, [institutionId]);

  // Fetch students in the target house when delete dialog opens. The users read rule holds only
  // for a query that names the institution, so this and the batch-clear below filter on it:
  // with `houseId ==` alone Firestore refuses the query for an institution admin, the count
  // never arrived, and the Delete button (disabled until it does) stayed disabled.
  useEffect(() => {
    if (!deleteTarget || !institutionId) return;
    setDeleteStudentCount(null);
    getDocs(
      query(
        collection(db, "users"),
        where("houseId", "==", deleteTarget.id),
        where("institutionId", "==", institutionId),
      )
    ).then(
      (snap) => setDeleteStudentCount(snap.size),
      // Without the count the Delete button stays disabled, so close the dialog instead.
      onLoadError("this house's students", () => setDeleteTarget(null)),
    );
  }, [deleteTarget, institutionId]);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || !institutionId) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      // Batch-clear houseId/houseName from all students in this house
      const affectedSnap = await getDocs(
        query(
          collection(db, "users"),
          where("houseId", "==", deleteTarget.id),
          where("institutionId", "==", institutionId),
        )
      );
      if (affectedSnap.size > 0) {
        const batch = writeBatch(db);
        affectedSnap.docs.forEach((d) =>
          batch.update(doc(db, "users", d.id), { houseId: null, houseName: null })
        );
        await batch.commit();
      }
      await deleteDoc(institutionDoc(institutionId, "houses", deleteTarget.id));
      // The batch above cleared houseId on its students.
      queryClient.invalidateQueries({ queryKey: ["users", institutionId] });
      setDeleteTarget(null);
    } catch {
      setDeleteError("Failed to delete. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  // Class filter: remembered for the browser session; a class that no longer exists falls back
  // to "All" (lib/listFilters.ts). A house matches when it has an active student in the class
  // (summariseHouses, from the cached users): no extra reads. Natural order, before slicing.
  const [classChoice, setClassChoice] = useState(() => getPersistedFilter("houses", "class"));
  const classFilter =
    !classes || classes.length === 0 ? classChoice : validChoice(classChoice, classes.map((c) => c.id));
  // The menu lists the classes running now (TL8, TL27) and keeps the chosen one.
  const classOptions = useMemo(
    () =>
      sortByNameNatural(activeOf(classes ?? [], [classFilter]), (c) => c.name).map((c) => ({
        value: c.id,
        label: c.name,
      })),
    [activeOf, classes, classFilter],
  );
  // Until the cached users list has loaded there is no per-house class data, so the class
  // filter is not applied yet (every house shows and the count reads "…") rather than
  // hiding every house for a moment.
  const classDataReady = users !== undefined;
  const shownHouses = useMemo(
    () =>
      sortByNameNatural(
        classDataReady ? housesWithClass(houses, houseSummaries, classFilter) : houses,
        (h) => h.name ?? "",
      ),
    [houses, houseSummaries, classFilter, classDataReady],
  );
  const paginatedData = shownHouses.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const renderRow = (item: House) => (
    <tr
      key={item.id}
      className="border-b border-gray-200 dark:border-gray-700 even:bg-slate-50 dark:even:bg-gray-800/60 text-sm hover:bg-lamaPurpleLight dark:hover:bg-gray-800"
    >
      <td className="flex items-center gap-4 p-4">
          <Link
            to={`/dashboard/list/houses/${item.id}`}
            className="font-medium text-sky-700 dark:text-sky-400 hover:underline"
          >
            {item.name}
          </Link>
        </td>
      <td className="hidden md:table-cell">
        {(() => {
          if (users === undefined) return usersError ? "—" : "…";
          const names = houseSummaries[item.id]?.classNames ?? [];
          if (names.length === 0) return "—";
          const { text, full } = shortList(names);
          return <span title={full}>{text}</span>;
        })()}
      </td>
      <td className="hidden md:table-cell">
        {(() => {
          if (users === undefined) return usersError ? "—" : "…";
          const summary = houseSummaries[item.id];
          if (!summary) return 0;
          return (
            <GenderBreakdown counts={{ total: summary.count, male: summary.male, female: summary.female, unspecified: summary.unspecified }}>
              {summary.count}
            </GenderBreakdown>
          );
        })()}
      </td>
      <td>
        <div className="flex items-center gap-2">
          <Link to={`/dashboard/list/houses/${item.id}`}>
            <button
              className="w-7 h-7 flex items-center justify-center rounded-full"
              style={{ backgroundColor: 'var(--brand-button-bg, #0284c7)' }}
              title={`View ${item.name}'s details`}
              aria-label={`View ${item.name}'s details`}
            >
              <Eye className="w-4 h-4 text-white" />
            </button>
          </Link>
          {role === "institution_admin" && (
            <>
              <FormModal table="house" type="update" data={item} />
              <button
                className="w-7 h-7 flex items-center justify-center rounded-full"
                style={{ backgroundColor: 'var(--brand-button-bg, #0284c7)' }}
                onClick={() => setDeleteTarget({ id: item.id, name: item.name })}
                title="Delete house"
                aria-label="Delete house"
              >
                <Trash2 className="w-4 h-4 text-white" />
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  );

  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded-md flex-1 m-4">
      {/* TOP */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="hidden md:block text-lg font-semibold">All Houses</h1>
        <FilterSelect
          label="Class"
          allLabel="All classes"
          options={classOptions}
          value={classFilter}
          onChange={(v) => {
            setClassChoice(v);
            setPersistedFilter("houses", "class", v);
            setPage(1);
          }}
        />
        <div className="flex items-center gap-4">
          {role === "institution_admin" && (
            <FormModal table="house" type="create" />
          )}
        </div>
        <ResultCount matching={shownHouses.length} total={houses.length} page={page} singular="house" plural="houses" loading={loading || (classFilter !== "" && !classDataReady)} />
      </div>

      {/* LIST */}
      <Table columns={columns} renderRow={renderRow} data={paginatedData} loading={loading} />

      {/* PAGINATION */}
      <Pagination total={shownHouses.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />

      {/* DELETE DIALOG: an alert (components/DialogShell.tsx), since it can't be undone and unassigns students. Cancel
          has the focus; Escape cancels, except while it deletes. */}
      {deleteTarget && (
        <DialogShell
          title={`Delete "${deleteTarget.name}"?`}
          onClose={() => { setDeleteTarget(null); setDeleteError(null); }}
          busy={deleting}
          alert
          describedBy="house-delete-detail"
        >
          <div id="house-delete-detail" aria-live="polite">
            {deleteStudentCount === null ? (
              <p className={DIALOG_TEXT_CLS}>Checking assigned students…</p>
            ) : deleteStudentCount > 0 ? (
              <p className="text-[0.875em] text-amber-800 dark:text-amber-300">
                {deleteStudentCount} student{deleteStudentCount !== 1 ? "s are" : " is"} currently
                assigned to this house and will be unassigned.
              </p>
            ) : (
              <p className={DIALOG_TEXT_CLS}>
                No students are currently assigned to this house.
              </p>
            )}
          </div>

          {deleteError && (
            <p role="alert" className="text-[0.875em] text-red-700 dark:text-red-400">{deleteError}</p>
          )}

          <div className={DIALOG_ACTIONS_CLS}>
            <button
              type="button"
              className={DIALOG_SECONDARY_CLS}
              onClick={() => { setDeleteTarget(null); setDeleteError(null); }}
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting || deleteStudentCount === null}
              className={DIALOG_DANGER_CLS}
              onClick={handleDeleteConfirm}
            >
              {deleting ? "Deleting…" : "Delete"}
            </button>
          </div>
        </DialogShell>
      )}
    </div>
  );
};

export default HousesListPage;
