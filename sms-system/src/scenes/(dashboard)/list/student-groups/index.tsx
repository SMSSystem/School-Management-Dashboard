import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { canEditStudentGroups } from "@/lib/roleCapabilities";
import { GROUP_SET_LIMITS, type GroupSetRecord } from "@/lib/groupSets/types";
import {
  createGroupSet,
  deleteGroupSet,
  renameGroupSet,
} from "@/lib/groupSets/saveGroupSet";
import {
  groupSetsKey,
  useGroupActor,
  useGroupRoster,
  useGroupSets,
  useStudentGroupsScope,
} from "@/hooks/useStudentGroups";
import StudentGroupsFilters from "./StudentGroupsFilters";
import SetCard from "./SetCard";
import NameDialog from "./NameDialog";
import ConfirmDeleteDialog from "./ConfirmDeleteDialog";
import CopySetDialog from "./CopySetDialog";
import TourButton from "@/components/TourButton";
import { nextTermId } from "@/lib/groupSets/copySet";

type Dialog =
  | { kind: "new" }
  | { kind: "rename"; set: GroupSetRecord }
  | { kind: "delete"; set: GroupSetRecord }
  | { kind: "copy"; set: GroupSetRecord }
  | null;

const PRIMARY_CLS =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-4 text-sm font-medium text-white hover:brightness-110 active:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

// Student Groups (GROUP_WORK_SPEC.md section 7.1, PR W1a): the group sets for one class, subject and term. Teachers of
// the subject, senior teachers of its department and admins make and change them; the spectator looks only.
export default function StudentGroupsPage() {
  const { role, institutionId } = useAuth();
  const canEdit = canEditStudentGroups(role);
  const scope = useStudentGroupsScope();
  const sets = useGroupSets(scope.classId, scope.subject, scope.termId);
  const roster = useGroupRoster(scope.classId, scope.subjectId);
  const actor = useGroupActor();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog>(null);
  const chosen = !!(scope.termId && scope.classId && scope.subjectId);
  const canCopy = !!nextTermId(scope.terms, scope.termId);
  const inst = institutionId ?? "";

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: groupSetsKey(
        inst,
        scope.classId,
        scope.subjectId,
        scope.termId,
      ),
    });

  const createSet = async (name: string) => {
    const id = await createGroupSet({
      institutionId: inst,
      scope: {
        classId: scope.classId,
        subjectId: scope.subjectId,
        termId: scope.termId,
        departmentId: scope.subject?.departmentId ?? "",
      },
      name,
      actor,
    });
    await refresh();
    navigate(`/dashboard/list/student-groups/${id}`);
  };

  return (
    <div className="m-2 flex flex-1 flex-col gap-4 rounded-md bg-white p-4 dark:bg-gray-900 sm:m-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-gray-900 dark:text-white">
            Student Groups
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {canEdit
              ? "Put a class's students into groups for group work. A set can be used for any assignment in its class, subject and term."
              : "The groups teachers have set up for each class and subject."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* "Take a tour" (GROUP_WORK_SPEC.md section 15, PR W4): never for a super_admin. */}
          {role !== "super_admin" && <TourButton tour="studentGroups" />}
          {canEdit && (
            <button
              id="tour-student-groups-new"
              type="button"
              onClick={() => setDialog({ kind: "new" })}
              disabled={!chosen}
              className={PRIMARY_CLS}
              style={{ backgroundColor: "var(--brand-button-bg, #027cbb)" }}
            >
              <Plus aria-hidden className="size-4" />
              New set
            </button>
          )}
        </div>
      </div>

      <StudentGroupsFilters {...scope} />

      <section aria-label="Group sets" aria-busy={sets.isFetching || undefined}>
        {!chosen ? (
          <p className="py-8 text-center text-sm text-gray-600 dark:text-gray-300">
            {scope.loading
              ? "Loading…"
              : "Choose a term, class and subject to see their group sets."}
          </p>
        ) : sets.isLoading ? (
          <ul
            className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
            aria-hidden
          >
            {[0, 1, 2].map((i) => (
              <li
                key={i}
                className="h-36 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800"
              />
            ))}
          </ul>
        ) : sets.isError ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 py-8 text-sm text-red-700 dark:text-red-300"
          >
            The group sets didn&rsquo;t load.
            <button
              type="button"
              onClick={() => sets.refetch()}
              className="min-h-11 rounded-md px-4 ring-1 ring-current"
            >
              Try again
            </button>
          </div>
        ) : (sets.data ?? []).length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-600 dark:text-gray-300">
            No group sets for {scope.subject?.name ?? "this subject"} in{" "}
            {scope.className || "this class"} yet.
            {canEdit && " Choose New set to make one."}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 [&>li]:max-w-xl">
            {(sets.data ?? []).map((set) => (
              <SetCard
                key={set.id}
                set={set}
                roster={roster.data ?? []}
                rosterReady={roster.isSuccess}
                canEdit={canEdit}
                onRename={() => setDialog({ kind: "rename", set })}
                onCopy={
                  canCopy ? () => setDialog({ kind: "copy", set }) : undefined
                }
                onDelete={() => setDialog({ kind: "delete", set })}
              />
            ))}
          </ul>
        )}
      </section>

      {dialog?.kind === "new" && (
        <NameDialog
          title="New group set"
          label="Set name"
          max={GROUP_SET_LIMITS.setName}
          saveLabel="Create set"
          onSave={createSet}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "rename" && (
        <NameDialog
          title="Rename group set"
          label="Set name"
          initial={dialog.set.name}
          max={GROUP_SET_LIMITS.setName}
          onSave={async (name) => {
            await renameGroupSet({
              institutionId: inst,
              set: dialog.set,
              name,
              actor,
            });
            await refresh();
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "copy" && (
        <CopySetDialog
          set={dialog.set}
          terms={scope.terms}
          classesFor={scope.classesForCopy}
          departmentId={scope.subject?.departmentId ?? ""}
          sourceRoster={roster.data ?? []}
          onCopied={async (id) => {
            await queryClient.invalidateQueries({
              queryKey: ["groupSets", inst],
            });
            navigate(`/dashboard/list/student-groups/${id}`);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "delete" && (
        <ConfirmDeleteDialog
          setName={dialog.set.name}
          groups={dialog.set.groups.length}
          onDelete={async () => {
            await deleteGroupSet({
              institutionId: inst,
              set: dialog.set,
              actor,
            });
            await refresh();
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
