import { useState, useEffect, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import {
  doc,
  onSnapshot,
  collection,
  query,
  where,
  getDocs,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/lib/AuthContext";
import { onLoadError } from "@/lib/reportError";
import FormModal from "@/components/FormModal";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
} from "@/components/dialogStyles";
import Table from "@/components/Table";
import { institutionDoc } from "@/lib/paths";
import { sortByName } from "@/lib/sortByName";
import { classNameOf } from "@/lib/classNames";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { isAccountInactive } from "@/lib/accountStatus";
import { queryClient } from "@/lib/queryClient";

type House = {
  id: string;
  name: string;
  description?: string;
  institutionId: string;
};

type AssignedStudent = {
  uid: string;
  name: string;
  status?: unknown;
  classId?: string | null;
  institutionStudentId?: string | null;
};

type AllStudent = {
  uid: string;
  name: string;
  houseId?: string | null;
  houseName?: string | null;
  classId?: string | null;
  institutionStudentId?: string | null;
};

const assignedColumns = [
  { header: "Student Name", accessor: "name" },
  { header: "Class", accessor: "classId", className: "hidden md:table-cell" },
  { header: "Student ID", accessor: "institutionStudentId", className: "hidden md:table-cell" },
];

const HouseDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const { role, institutionId } = useAuth();

  const [house, setHouse] = useState<House | null>(null);
  const [houseLoading, setHouseLoading] = useState(true);
  const [assignedStudents, setAssignedStudents] = useState<AssignedStudent[]>([]);

  // Manage panel state
  const [manageOpen, setManageOpen] = useState(false);
  const [allStudents, setAllStudents] = useState<AllStudent[]>([]);
  const [allStudentsLoading, setAllStudentsLoading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!id || !institutionId || institutionId === "*") return;
    return onSnapshot(
      institutionDoc(institutionId, "houses", id),
      (snap) => {
        setHouseLoading(false);
        if (snap.exists()) {
          setHouse({ id: snap.id, ...snap.data() } as House);
        } else {
          setHouse(null);
        }
      },
      onLoadError("this house", () => setHouseLoading(false)),
    );
  }, [id, institutionId]);

  useEffect(() => {
    if (!id || !institutionId || institutionId === "*") return;
    return onSnapshot(
      query(
        collection(db, "users"),
        where("institutionId", "==", institutionId),
        where("houseId", "==", id),
        where("role", "==", "student"),
      ),
      (snap) =>
        setAssignedStudents(
          snap.docs.map((d) => ({
            uid: d.id,
            name: d.data().name as string,
            status: d.data().status,
            classId: (d.data().classId as string | null | undefined) ?? null,
            institutionStudentId: (d.data().institutionStudentId as string | null | undefined) ?? null,
          }))
        ),
      onLoadError("this house's students"),
    );
  }, [id, institutionId]);

  useEffect(() => {
    if (!manageOpen || !institutionId || institutionId === "*") return;
    setAllStudentsLoading(true);
    getDocs(
      query(
        collection(db, "users"),
        where("institutionId", "==", institutionId),
        where("role", "==", "student"),
      )
    ).then((snap) => {
      const students: AllStudent[] = snap.docs.map((d) => ({
        uid: d.id,
        name: d.data().name as string,
        houseId: (d.data().houseId as string | null | undefined) ?? null,
        houseName: (d.data().houseName as string | null | undefined) ?? null,
        classId: (d.data().classId as string | null | undefined) ?? null,
        institutionStudentId: (d.data().institutionStudentId as string | null | undefined) ?? null,
      }));
      students.sort((a, b) => a.name.localeCompare(b.name));
      setAllStudents(students);
      setSelected(new Set(students.filter((s) => s.houseId === id).map((s) => s.uid)));
      setAllStudentsLoading(false);
    }, onLoadError("the students to choose from", () => setAllStudentsLoading(false)));
  }, [manageOpen, institutionId, id]);

  const handleSaveAssignments = async () => {
    if (!house || !id) return;
    setSaving(true);
    setSaveError(null);
    try {
      const originallyInHouse = new Set(
        allStudents.filter((s) => s.houseId === id).map((s) => s.uid)
      );
      const toAdd = [...selected].filter((uid) => !originallyInHouse.has(uid));
      const toRemove = [...originallyInHouse].filter((uid) => !selected.has(uid));

      if (toAdd.length > 0 || toRemove.length > 0) {
        const batch = writeBatch(db);
        toAdd.forEach((uid) =>
          batch.update(doc(db, "users", uid), { houseId: id, houseName: house.name })
        );
        toRemove.forEach((uid) =>
          batch.update(doc(db, "users", uid), { houseId: null, houseName: null })
        );
        await batch.commit();
        // The Houses list reads its Students and Class columns from this cache.
        queryClient.invalidateQueries({ queryKey: ["users", institutionId] });
      }
      setManageOpen(false);
    } catch {
      setSaveError("Failed to save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // The table lists students A-Z by name (the live query comes back in document
  // order), and shows the class by name: a user document stores only the id.
  const { data: classes } = useInstitutionClasses();
  // Deactivated students are left out, so this list matches the Houses list's
  // Students count (which also skips them).
  const sortedAssigned = useMemo(
    () => sortByName(assignedStudents.filter((s) => !isAccountInactive(s.status)), (s) => s.name),
    [assignedStudents],
  );

  const renderAssignedRow = (item: AssignedStudent) => (
    <tr
      key={item.uid}
      className="border-b border-gray-200 dark:border-gray-700 even:bg-slate-50 dark:even:bg-gray-800/60 text-sm hover:bg-lamaPurpleLight dark:hover:bg-gray-800"
    >
      <td className="p-4">{item.name}</td>
      <td className="hidden md:table-cell p-4">{classNameOf(classes, item.classId)}</td>
      <td className="hidden md:table-cell p-4">{item.institutionStudentId ?? "—"}</td>
    </tr>
  );

  if (houseLoading) {
    return <div className="p-8 text-center text-gray-500 text-sm">Loading…</div>;
  }

  if (!house) {
    return (
      <div className="p-8 text-center flex flex-col items-center gap-3">
        <p className="text-gray-500">House not found.</p>
        <Link to="/dashboard/list/houses" className="text-sky-600 underline text-sm">
          ← Back to Houses
        </Link>
      </div>
    );
  }

  return (
    <div className="p-4 flex flex-col gap-4">
      <Link
        to="/dashboard/list/houses"
        className="text-sm text-sky-600 hover:underline self-start"
      >
        ← Back to Houses
      </Link>

      {/* House info card */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded-md flex flex-col gap-3">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-semibold flex-1">{house.name}</h1>
          {role === "institution_admin" && (
            <FormModal table="house" type="update" data={house} />
          )}
        </div>
        {house.description ? (
          <p className="text-sm text-gray-600 dark:text-gray-300">{house.description}</p>
        ) : (
          <p className="text-sm text-gray-400 italic">No description.</p>
        )}
      </div>

      {/* Assigned students */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-md flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">
            Assigned Students ({assignedStudents.length})
          </h2>
          {role === "institution_admin" && (
            <button
              className="bg-lamaYellow text-sm px-4 py-1.5 rounded-md hover:opacity-90"
              onClick={() => { setSaveError(null); setManageOpen(true); }}
            >
              Manage Students
            </button>
          )}
        </div>

        {assignedStudents.length === 0 ? (
          <p className="text-sm text-gray-400 py-6 text-center">
            No students assigned to this house yet.
          </p>
        ) : (
          <Table
            columns={assignedColumns}
            renderRow={renderAssignedRow}
            data={sortedAssigned}
          />
        )}
      </div>

      {/* Manage Students: the shared dialog (components/DialogShell.tsx), a roomy card. Escape and the X cancel, except
          while it saves; the student list scrolls inside it while the heading and buttons stay in view. */}
      {manageOpen && (
        <DialogShell
          title={`Manage Students — ${house.name}`}
          onClose={() => { setManageOpen(false); setSaveError(null); }}
          busy={saving}
          card
        >
            <p className="text-xs text-gray-600 dark:text-gray-400">
              Check a student to assign them to this house. Students in another house will be moved automatically.
            </p>

            {allStudentsLoading ? (
              <p className="text-sm text-center text-gray-600 dark:text-gray-400 py-6">Loading students…</p>
            ) : allStudents.length === 0 ? (
              <p className="text-sm text-center text-gray-600 dark:text-gray-400 py-6">
                No students found in this institution.
              </p>
            ) : (
              <div className="min-h-0 overflow-y-auto flex-1 flex flex-col divide-y divide-gray-100 dark:divide-gray-700">
                {allStudents.map((student) => {
                  const isChecked = selected.has(student.uid);
                  const inOtherHouse = student.houseId && student.houseId !== id;
                  return (
                    <label
                      key={student.uid}
                      className="flex items-start gap-3 py-2.5 px-1 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 shrink-0"
                        checked={isChecked}
                        onChange={(e) => {
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(student.uid);
                            else next.delete(student.uid);
                            return next;
                          });
                        }}
                      />
                      <span className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium">{student.name}</span>
                        {inOtherHouse && isChecked && (
                          <span className="text-xs text-amber-800 dark:text-amber-300">
                            Will be moved from {student.houseName ?? "another house"}.
                          </span>
                        )}
                        {inOtherHouse && !isChecked && (
                          <span className="text-xs text-gray-600 dark:text-gray-400">
                            Currently in {student.houseName ?? "another house"}.
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {saveError && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-400 text-center">{saveError}</p>
            )}

            <div className={`${DIALOG_ACTIONS_CLS} pt-2 border-t border-gray-100 dark:border-gray-700`}>
              <button
                type="button"
                className={DIALOG_SECONDARY_CLS}
                onClick={() => { setManageOpen(false); setSaveError(null); }}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving || allStudentsLoading}
                className={DIALOG_PRIMARY_CLS}
                style={DIALOG_PRIMARY_STYLE}
                onClick={handleSaveAssignments}
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
        </DialogShell>
      )}
    </div>
  );
};

export default HouseDetailPage;
