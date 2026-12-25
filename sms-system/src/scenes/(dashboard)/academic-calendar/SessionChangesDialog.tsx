import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DialogShell from "@/components/DialogShell";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useAuth } from "@/lib/AuthContext";
import { actorName, staffFallback } from "@/lib/auditEntry";
import { reportError } from "@/lib/reportError";
import { REFERENCE_STALE_MS } from "@/lib/queryPolicies";
import { useSessionChanges } from "@/lib/sessionChangesQuery";
import { deleteLeftover, savedAfterChange } from "@/lib/sessionLeftovers";
import { resetRunPastAssignments } from "@/lib/classTermAssignments";
import { registerLink } from "@/lib/sessions/registerLink";
import { TbdText } from "@/components/sessions/TbdText";
import type { SubjectEnd } from "@/lib/sessions";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useInstitutionSubjects } from "@/hooks/useInstitutionSubjects";
import { listRows, type ListRow } from "./sessionChangesListRows";

// A time block's Session changes list (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 7 and SC25, PR
// SC-D2), loaded only when an admin or a spectator opens it from the block's card. TBD first, then by date, with a
// Subject filter. Each row opens the Subject Register at that subject, class and week, where Change session and Undo
// live; a change that no longer applies (a leftover) can instead be deleted here, by an institution admin. For an
// admin or a spectator, a row whose original date later got a saved register says so, to undo or keep from the
// register. Deleting a leftover for a class taken off its subject also puts that class's assignments of the subject
// that ran past the block's end back on it, as its subject end goes too.

// Both row actions are at least 44 px tall (spec 9.2).
const linkCls =
  "inline-flex min-h-11 items-center font-medium text-sky-700 underline underline-offset-2 hover:no-underline dark:text-sky-300";
const deleteCls =
  "inline-flex min-h-11 items-center rounded-md border border-red-300 px-3 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-700 dark:text-red-300 dark:hover:bg-red-900/20";

export default function SessionChangesDialog({
  institutionId,
  termId,
  blockName,
  mayDelete,
  onClose,
}: {
  institutionId: string;
  termId: string;
  blockName: string;
  /** Institution admins; a spectator only reads. */
  mayDelete: boolean;
  onClose: () => void;
}) {
  const { docs, rows, ends } = useBlockRows(institutionId, termId, mayDelete);
  const [subjectId, setSubjectId] = useState("");
  const { deleting, setDeleting, busy, error, confirmDelete } =
    useLeftoverDelete(institutionId, ends);

  const shown = subjectId
    ? rows.filter((r) => r.change.subjectId === subjectId)
    : rows;
  const subjectOptions = [
    ...new Map(rows.map((r) => [r.change.subjectId, r.subjectName])).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1]));

  return (
    <>
      <DialogShell
        title={`Session changes · ${blockName}`}
        onClose={onClose}
        wide
      >
        <div className="flex flex-col gap-3 p-4 text-sm">
          {subjectOptions.length > 1 && (
            <SubjectFilter
              options={subjectOptions}
              value={subjectId}
              onChange={setSubjectId}
            />
          )}
          <ListStatus
            loading={docs.isLoading}
            failed={docs.isError}
            error={error}
            empty={docs.isSuccess && shown.length === 0}
          />
          {shown.length > 0 && (
            <ul className="flex flex-col divide-y divide-gray-200 dark:divide-gray-700">
              {shown.map((r) => (
                <SessionChangeRow
                  key={r.change.id}
                  row={r}
                  mayDelete={mayDelete}
                  onDelete={setDeleting}
                />
              ))}
            </ul>
          )}
        </div>
      </DialogShell>
      {deleting && (
        <ConfirmDialog
          title="Delete this session change?"
          message={`${deleting.subjectName} · ${deleting.className}: ${deleting.tbd ? deleting.what.replace(/TBD$/, "to be determined") : deleting.what}. ${deleting.leftover} It can't be undone; the Audit Log records it.`}
          confirmLabel="Delete"
          tone="danger"
          busy={busy}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  );
}

/** One row: what happened, the reason and who; Open in register, or Delete for a leftover (admins only). */
function SessionChangeRow({
  row: r,
  mayDelete,
  onDelete,
}: {
  row: ListRow;
  mayDelete: boolean;
  onDelete: (row: ListRow) => void;
}) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 py-2">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="font-semibold">
          {r.subjectName} · {r.className}
        </span>
        <span>
          {/* "TBD" is read as "to be determined" (spec 9.3). */}
          {r.tbd ? (
            <>
              {r.what.replace(/TBD$/, "")}
              <TbdText />
            </>
          ) : (
            r.what
          )}
        </span>
        {r.change.reason && (
          <span className="text-gray-600 dark:text-gray-300">
            Reason: {r.change.reason}
          </span>
        )}
        {r.by && (
          <span className="text-gray-600 dark:text-gray-300">By {r.by}</span>
        )}
        {r.savedAfter && (
          <span className="italic">Saved after this session was changed</span>
        )}
        {r.leftover && (
          <span className="text-amber-800 dark:text-amber-300">
            {r.leftover}
          </span>
        )}
      </div>
      {r.leftover ? (
        mayDelete && (
          <button
            type="button"
            onClick={() => onDelete(r)}
            className={deleteCls}
            title={`Delete this session change of ${r.subjectName} · ${r.className}`}
          >
            Delete
          </button>
        )
      ) : (
        <Link
          to={registerLink({
            subjectId: r.change.subjectId,
            classId: r.change.classId,
            termId: r.change.termId,
            date: r.change.originalDate ?? r.change.newDate,
          })}
          className={linkCls}
          title={`Open the Subject Register for ${r.subjectName} · ${r.className}`}
        >
          Open in register
        </Link>
      )}
    </li>
  );
}

/** The Subject filter, shown when the block's changes cover more than one subject. */
function SubjectFilter({
  options,
  value,
  onChange,
}: {
  options: [string, string][];
  value: string;
  onChange: (subjectId: string) => void;
}) {
  return (
    <label className="flex flex-wrap items-center gap-2">
      <span className="font-medium">Subject</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        title="Show the session changes of one subject"
        className="rounded-md border border-gray-300 px-2 py-1 dark:border-gray-600 dark:bg-gray-700"
      >
        <option value="">All subjects</option>
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Loading, a failed read, a failed delete, or no changes. */
function ListStatus({
  loading,
  failed,
  error,
  empty,
}: {
  loading: boolean;
  failed: boolean;
  error: string | null;
  empty: boolean;
}) {
  return (
    <>
      {loading && <p role="status">Loading session changes…</p>}
      {failed && (
        <p role="alert">
          Could not load the session changes. Close this and try again.
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {empty && <p>No sessions of this block have been changed.</p>}
    </>
  );
}

/** Deleting a leftover from the list: the row being confirmed, and the failure message if the delete fails. */
function useLeftoverDelete(institutionId: string, ends: readonly SubjectEnd[]) {
  const { user, role, displayName } = useAuth();
  const [deleting, setDeleting] = useState<ListRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!deleting?.leftover || !user) return;
    setBusy(true);
    setError(null);
    try {
      await deleteLeftover({
        institutionId,
        change: deleting.change,
        ends,
        subjectName: deleting.subjectName,
        className: deleting.className,
        why: deleting.leftover,
        uid: user.uid,
        name: actorName(displayName, user.email, staffFallback(role)),
      });
      if (resetsAssignments(deleting, ends)) await resetAfterDelete(deleting);
    } catch (err) {
      reportError(err, { what: "a session change", quiet: true });
      setError(
        "Could not delete the session change. Check your connection and try again.",
      );
    } finally {
      // Closed either way, so a failure's message in the list isn't hidden behind it.
      setBusy(false);
      setDeleting(null);
    }
  }

  // The change is already deleted, so a failure here only leaves the assignments' dates to move by hand.
  async function resetAfterDelete(row: ListRow) {
    const { classId, termId, subjectId } = row.change;
    try {
      await resetRunPastAssignments(institutionId, classId, termId, subjectId);
    } catch (err) {
      reportError(err, { what: "the class's assignments", quiet: true });
      setError(
        `The session change was deleted, but ${row.className}'s ${row.subjectName} assignments due after the block's end couldn't be moved back inside it. Edit their due dates.`,
      );
    }
  }

  return { deleting, setDeleting, busy, error, confirmDelete };
}

/** A class taken off its subject loses its subject end with the leftover, so its run-past assignments go back too. */
function resetsAssignments(row: ListRow, ends: readonly SubjectEnd[]): boolean {
  return (
    row.leftoverKind === "class-unlinked" &&
    ends.some((e) => e.changeId === row.change.id)
  );
}

/** The block's changes as rows, with the subject ends a delete needs and the read's state. */
function useBlockRows(
  institutionId: string,
  termId: string,
  mayDelete: boolean,
) {
  const { role } = useAuth();
  // Admins and spectators may read registers, so both see the "saved after" flag.
  const readSaved = mayDelete || role === "spectator";
  const docs = useSessionChanges(institutionId, [termId]);
  const subjectsQuery = useInstitutionSubjects();
  const classesQuery = useInstitutionClasses();
  // Leftovers are only worked out once both lists are in, so nothing looks deleted while they load.
  const known = subjectsQuery.isSuccess && classesQuery.isSuccess;
  const subjects = useMemo(
    () => subjectsQuery.data ?? [],
    [subjectsQuery.data],
  );
  const classes = useMemo(() => classesQuery.data ?? [], [classesQuery.data]);
  const changes = useMemo(() => docs.data?.changes ?? [], [docs.data]);
  const ends = docs.data?.ends ?? [];
  const saved = useQuery({
    queryKey: [
      "sessionChanges",
      institutionId,
      "savedAfter",
      termId,
      ...changes.map((c) => c.id).sort(),
    ],
    queryFn: () => savedAfterChange(institutionId, changes),
    enabled: readSaved && changes.length > 0,
    staleTime: REFERENCE_STALE_MS,
  });
  const rows = useMemo(
    () => listRows(changes, subjects, classes, saved.data ?? [], known),
    [changes, subjects, classes, saved.data, known],
  );
  return { docs, rows, ends };
}
