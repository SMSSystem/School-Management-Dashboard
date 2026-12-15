import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/AuthContext";
import {
  addGroup,
  hasChanges,
  moveGroup,
  moveStudent,
  removeGroup,
  renameGroup,
  setProblems,
} from "@/lib/groupSets/setPlanner";
import {
  GroupSetConflictError,
  saveGroupSet,
  writeViewBatches,
  type ViewOp,
} from "@/lib/groupSets/saveGroupSet";
import type {
  GroupSetBody,
  GroupSetRecord,
  RosterStudent,
} from "@/lib/groupSets/types";
import { useGroupActor } from "@/hooks/useStudentGroups";

const bodyOf = (set: GroupSetRecord): GroupSetBody => ({
  name: set.name,
  groups: set.groups,
  memberGroup: set.memberGroup,
});

// The editor's state (GROUP_WORK_SPEC.md 7.2 and 7.3): the set as loaded, the changes made since, and saving. Each
// change is announced to screen readers through `announce` (the page's aria-live region).
export function useGroupSetEditor(
  set: GroupSetRecord | null | undefined,
  roster: readonly RosterStudent[],
) {
  const { institutionId } = useAuth();
  const actor = useGroupActor();
  const queryClient = useQueryClient();
  const loaded = useMemo(() => (set ? bodyOf(set) : null), [set]);
  const [body, setBody] = useState<GroupSetBody | null>(loaded);
  const [announce, setAnnounce] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState("");
  const [failed, setFailed] = useState<ViewOp[][]>([]);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  // A freshly loaded set (first load, or after a save or a reload) replaces the working copy.
  useEffect(() => setBody(loaded), [loaded]);

  const dirty = !!loaded && !!body && hasChanges(loaded, body);
  const groupName = (id: string | null) =>
    body?.groups.find((g) => g.id === id)?.name ?? "Not in a group";
  const change = (next: GroupSetBody, message: string) => {
    setBody(next);
    setAnnounce(message);
    setError("");
  };

  const actions = {
    addGroup: () => {
      if (!body) return;
      const next = addGroup(body);
      if (next === body) return setError("A set can have at most 60 groups.");
      change(next, `${next.groups[next.groups.length - 1].name} added.`);
    },
    renameGroup: (id: string, name: string) =>
      body && change(renameGroup(body, id, name), `Group renamed to ${name}.`),
    removeGroup: (id: string) =>
      body &&
      change(
        removeGroup(body, id),
        `${groupName(id)} removed. Its students are not in a group.`,
      ),
    moveGroup: (id: string, step: -1 | 1) =>
      body &&
      change(
        moveGroup(body, id, step),
        `${groupName(id)} moved ${step < 0 ? "up" : "down"}.`,
      ),
    moveStudent: (student: RosterStudent, groupId: string | null) =>
      body &&
      change(
        moveStudent(body, student.uid, groupId),
        `${student.name} moved to ${groupName(groupId)}.`,
      ),
    discard: () => {
      setBody(loaded);
      setAnnounce("Changes discarded.");
      setError("");
    },
  };

  const reload = async () => {
    setConflict("");
    await queryClient.invalidateQueries({
      queryKey: ["groupSet", institutionId ?? "", set?.id ?? ""],
    });
  };

  const save = async () => {
    if (!set || !body || !institutionId) return;
    const problems = setProblems(body);
    if (problems.length > 0) return setError(problems.join(" "));
    setSaving(true);
    setError("");
    try {
      const left = await saveGroupSet({
        institutionId,
        loaded: set,
        next: body,
        roster,
        actor,
      });
      setFailed(left);
      setSavedAt(new Date());
      setAnnounce(
        left.length > 0
          ? "Groups saved, but some group details weren't updated."
          : "Saved.",
      );
      await queryClient.invalidateQueries({
        queryKey: ["groupSet", institutionId, set.id],
      });
      await queryClient.invalidateQueries({
        queryKey: ["groupSets", institutionId],
      });
    } catch (err) {
      if (err instanceof GroupSetConflictError) setConflict(err.message);
      else
        setError(
          "The groups didn't save. Check your connection and try again.",
        );
    } finally {
      setSaving(false);
    }
  };

  const retryDetails = async () => {
    if (!set || !institutionId) return;
    setSaving(true);
    const left = await writeViewBatches(institutionId, set.id, failed);
    setFailed(left);
    setSaving(false);
    setAnnounce(
      left.length > 0
        ? "Some group details still weren't updated."
        : "Group details updated.",
    );
  };

  return {
    body,
    dirty,
    saving,
    error,
    conflict,
    detailsFailed: failed.length > 0,
    savedAt,
    announce,
    actions,
    save,
    reload,
    retryDetails,
  };
}
