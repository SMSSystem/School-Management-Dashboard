import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, Plus, Shuffle } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { canEditStudentGroups } from "@/lib/roleCapabilities";
import {
  groupNameProblem,
  membersByGroup,
  setWarnings,
  sortedGroups,
  unassigned,
} from "@/lib/groupSets/setPlanner";
import { GROUP_SET_LIMITS, type GroupEntry } from "@/lib/groupSets/types";
import { useGroupRoster, useGroupSet } from "@/hooks/useStudentGroups";
import SubmittedGroupsNote from "./SubmittedGroupsNote";
import { useNavigationGuard } from "@/hooks/useNavigationGuard";
import { useFlip } from "@/hooks/useFlip";
import NameDialog from "../NameDialog";
import GroupFieldset from "./GroupFieldset";
import MakeGroupsDialog from "./MakeGroupsDialog";
import RebuildNote from "./RebuildNote";
import StudentMoveRow from "./StudentMoveRow";
import { useGroupSetEditor } from "./useGroupSetEditor";
import TourButton from "@/components/TourButton";

const BTN =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
const QUIET = `${BTN} text-gray-700 ring-1 ring-gray-300 hover:bg-gray-50 active:bg-gray-100 dark:text-gray-200 dark:ring-gray-600 dark:hover:bg-gray-700`;

// The group set editor (GROUP_WORK_SPEC.md 7.2 and 7.3, PR W1a): students not in a group first, then one fieldset per
// group. Every move is made with a "Move to" select and saved together; leaving with unsaved moves asks first.
export default function GroupSetEditorPage() {
  const { setId } = useParams();
  const { role } = useAuth();
  const readOnly = !canEditStudentGroups(role);
  const setQuery = useGroupSet(setId);
  const set = setQuery.data;
  const rosterQuery = useGroupRoster(set?.classId, set?.subjectId);
  const roster = rosterQuery.data ?? [];
  const editor = useGroupSetEditor(set, roster);
  const [renaming, setRenaming] = useState<GroupEntry | null>(null);
  const [making, setMaking] = useState(false);
  const { flip, root } = useFlip();
  // A move draws the row again in its new group, so its select is a new element: give it back the focus, so keyboard
  // and screen-reader users stay on the student they moved (GROUP_WORK_SPEC.md 11.3). Only after a move, never on load.
  const movedUid = useRef<string | null>(null);
  useEffect(() => {
    const uid = movedUid.current;
    if (!uid) return;
    movedUid.current = null;
    document
      .querySelector<HTMLSelectElement>(
        `select[data-move-uid="${CSS.escape(uid)}"]`,
      )
      ?.focus();
  });
  useNavigationGuard(
    // After a save whose read-back failed the moves are stored, so leaving loses nothing.
    editor.dirty && !editor.saving && !editor.mustReload,
    "Your group changes aren't saved yet.",
  );

  const back = (
    <Link
      to="/dashboard/list/student-groups"
      className="text-sm text-sky-700 underline dark:text-sky-300"
    >
      ← Back to Student Groups
    </Link>
  );
  if (setQuery.isLoading || (set && rosterQuery.isLoading)) {
    return (
      <div
        className="m-2 flex flex-col gap-4 rounded-md bg-white p-4 dark:bg-gray-900 sm:m-4"
        aria-busy
      >
        {back}
        <div className="h-8 w-60 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
        <div className="h-40 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
      </div>
    );
  }
  if (setQuery.isError || rosterQuery.isError || !set || !editor.body) {
    return (
      <div className="m-2 flex flex-col items-start gap-3 rounded-md bg-white p-4 dark:bg-gray-900 sm:m-4">
        {back}
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {set === null
            ? "This group set doesn't exist any more."
            : "The group set didn't load."}
        </p>
        {set !== null && (
          <button
            type="button"
            className={QUIET}
            onClick={() =>
              setQuery.isError ? setQuery.refetch() : rosterQuery.refetch()
            }
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  const body = editor.body;
  const groups = sortedGroups(body.groups);
  const members = membersByGroup(body, roster);
  const loose = unassigned(body, roster);
  const warnings = setWarnings(body, roster);
  const single = new Map(
    warnings.flatMap((w) =>
      w.kind === "single" ? [[w.groupId, w.text] as const] : [],
    ),
  );
  const base = editor.baseline ?? set;
  const movedFrom = (uid: string) =>
    base.memberGroup[uid] !== body.memberGroup[uid];
  const reloadNote =
    editor.conflict ||
    (editor.mustReload ? "Saved. Reload before making more changes." : "");
  const row = (student: (typeof roster)[number]) => (
    <StudentMoveRow
      key={student.uid}
      student={student}
      groupId={body.memberGroup[student.uid] ?? null}
      groups={groups}
      moved={movedFrom(student.uid)}
      readOnly={readOnly}
      onMove={(gid) => {
        movedUid.current = student.uid;
        editor.actions.moveStudent(student, gid);
      }}
      rowRef={flip(student.uid)}
    />
  );

  return (
    <div className="m-2 flex flex-col gap-4 rounded-md bg-white p-4 dark:bg-gray-900 sm:m-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {back}
        {/* "Take a tour" (GROUP_WORK_SPEC.md section 15, PR W4): never for a super_admin. */}
        {role !== "super_admin" && <TourButton tour="groupSetEditor" />}
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-lg font-semibold text-gray-900 dark:text-white">
            {body.name}
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {roster.length === 1
              ? "1 student takes"
              : `${roster.length} students take`}{" "}
            this subject in the class.
            {editor.savedAt &&
              !editor.dirty &&
              ` Saved ${editor.savedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`}
          </p>
        </div>
        {!readOnly && (
          <div id="tour-group-set-save" className="flex flex-wrap gap-2">
            <button
              type="button"
              className={QUIET}
              onClick={editor.actions.discard}
              disabled={!editor.dirty || editor.saving}
            >
              Discard changes
            </button>
            <button
              type="button"
              className={`${BTN} text-white hover:brightness-110 active:brightness-95`}
              style={{ backgroundColor: "var(--brand-button-bg, #027cbb)" }}
              onClick={editor.save}
              disabled={!editor.dirty || editor.saving || editor.mustReload}
            >
              {editor.saving ? "Saving…" : "Save groups"}
            </button>
          </div>
        )}
      </div>

      <p aria-live="polite" className="sr-only">
        {editor.announce}
      </p>
      {editor.error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {editor.error}
        </p>
      )}
      {reloadNote && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-100"
        >
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          {reloadNote}
          <button type="button" className={QUIET} onClick={editor.reload}>
            Reload
          </button>
        </div>
      )}
      {editor.detailsFailed && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-100"
        >
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          Some group details weren&rsquo;t updated. Try again.
          <button
            type="button"
            className={QUIET}
            onClick={editor.retryDetails}
            disabled={editor.saving}
          >
            Try again
          </button>
        </div>
      )}
      <RebuildNote
        set={base}
        roster={roster}
        enabled={
          !readOnly &&
          !editor.dirty &&
          !editor.saving &&
          !editor.mustReload &&
          !editor.detailsFailed &&
          rosterQuery.isSuccess
        }
      />
      <SubmittedGroupsNote set={set} />
      {warnings
        .filter((w) => w.kind === "unassigned")
        .map((w) => (
          <p
            key={w.kind}
            className="flex items-center gap-1.5 text-sm text-amber-800 dark:text-amber-200"
          >
            <AlertTriangle aria-hidden className="size-4 shrink-0" />
            {w.text}
          </p>
        ))}

      <div
        ref={root}
        className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3 [&>fieldset]:max-w-xl"
      >
        <GroupFieldset name="Not in a group" count={loose.length} readOnly>
          {loose.map(row)}
        </GroupFieldset>
        {groups.map((g, i) => (
          <GroupFieldset
            key={g.id}
            name={g.name}
            count={members.get(g.id)?.length ?? 0}
            warning={single.get(g.id)}
            readOnly={readOnly}
            first={i === 0}
            last={i === groups.length - 1}
            onRename={() => setRenaming(g)}
            onUp={() => editor.actions.moveGroup(g.id, -1)}
            onDown={() => editor.actions.moveGroup(g.id, 1)}
            onRemove={() => editor.actions.removeGroup(g.id)}
          >
            {(members.get(g.id) ?? []).map(row)}
          </GroupFieldset>
        ))}
      </div>

      {!readOnly && (
        <div id="tour-group-set-tools" className="flex flex-wrap gap-2 self-start">
          <button
            type="button"
            className={QUIET}
            onClick={editor.actions.addGroup}
            disabled={groups.length >= GROUP_SET_LIMITS.groups}
          >
            <Plus aria-hidden className="size-4" />
            Add group
          </button>
          <button
            type="button"
            className={QUIET}
            onClick={() => setMaking(true)}
            disabled={editor.mustReload}
          >
            <Shuffle aria-hidden className="size-4" />
            Make groups
          </button>
        </div>
      )}

      {making && (
        <MakeGroupsDialog
          roster={roster}
          hasGroups={groups.length > 0}
          onApply={editor.actions.replaceGroups}
          onClose={() => setMaking(false)}
        />
      )}

      {renaming && (
        <NameDialog
          title="Rename group"
          label="Group name"
          initial={renaming.name}
          max={GROUP_SET_LIMITS.groupName}
          saveLabel="Rename"
          validate={(name) => groupNameProblem(body.groups, renaming.id, name)}
          onSave={(name) => {
            editor.actions.renameGroup(renaming.id, name);
          }}
          onClose={() => setRenaming(null)}
        />
      )}
    </div>
  );
}
