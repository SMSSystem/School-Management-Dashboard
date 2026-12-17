import { useState } from "react";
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
import { checkFrozenMoves } from "@/lib/groupSets/frozenMovesRead";

const bodyOf = (set: GroupSetRecord): GroupSetBody => ({
  name: set.name,
  groups: set.groups,
  memberGroup: set.memberGroup,
});

// The editor's state (GROUP_WORK_SPEC.md 7.2 and 7.3): the set as it was last loaded or saved (`baseline`), the changes
// made since, and saving. A load replaces the baseline only while nothing is unsaved, so a refetch (a reconnect, say)
// never throws away someone's moves; a save that someone else beat is caught by the conflict check instead. Each change
// is announced to screen readers through `announce` (the page's aria-live region).
export function useGroupSetEditor(
  set: GroupSetRecord | null | undefined,
  roster: readonly RosterStudent[],
) {
  const { institutionId } = useAuth();
  const actor = useGroupActor();
  const queryClient = useQueryClient();
  const [baseline, setBaseline] = useState<GroupSetRecord | null>(set ?? null);
  const [body, setBody] = useState<GroupSetBody | null>(
    set ? bodyOf(set) : null,
  );
  const [seen, setSeen] = useState(set);
  const [announce, setAnnounce] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState("");
  const [mustReload, setMustReload] = useState(false);
  const [failed, setFailed] = useState<ViewOp[][]>([]);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  const dirty = !!baseline && !!body && hasChanges(bodyOf(baseline), body);

  // A newly loaded set becomes the baseline only when there is nothing unsaved to lose.
  if (set !== seen) {
    setSeen(set);
    if (set && !dirty) {
      setBaseline(set);
      setBody(bodyOf(set));
    }
  }

  const start = (fresh: GroupSetRecord) => {
    setBaseline(fresh);
    setBody(bodyOf(fresh));
  };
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
    // Make groups of N: the new groups replace the old ones; nothing is saved until Save.
    replaceGroups: (made: Pick<GroupSetBody, "groups" | "memberGroup">) =>
      body &&
      change(
        { ...body, ...made },
        `Groups made: ${made.groups.length} groups. Save to keep them.`,
      ),
    // Back to the newest stored copy: one fetched while there were changes wasn't adopted, and saving on top of the
    // older baseline would only meet a conflict.
    discard: () => {
      const latest = set ?? baseline;
      if (latest) start(latest);
      setAnnounce("Changes discarded.");
      setError("");
    },
  };

  const setKey = ["groupSet", institutionId ?? "", set?.id ?? ""];

  /** Loads the stored set again and starts from it, dropping unsaved changes (after a conflict, or a lost read-back). */
  const reload = async () => {
    setConflict("");
    setError("");
    await queryClient.invalidateQueries({ queryKey: setKey });
    const fresh = queryClient.getQueryData<GroupSetRecord | null>(setKey);
    if (fresh) {
      start(fresh);
      setMustReload(false);
    }
  };

  const save = async () => {
    if (!baseline || !body || !institutionId || mustReload) return;
    const problems = setProblems(body);
    if (problems.length > 0) return setError(problems.join(" "));
    setSaving(true);
    setError("");
    try {
      // GW21: no joining a group after handing in alone, and no leaving a group that has handed in (PR W2b1).
      const frozen = await checkFrozenMoves({
        institutionId,
        loaded: baseline,
        next: body,
        studentName: (uid) =>
          roster.find((s) => s.uid === uid)?.name ?? "A student",
      });
      if (frozen) {
        setError(frozen);
        return;
      }
      const result = await saveGroupSet({
        institutionId,
        loaded: baseline,
        next: body,
        roster,
        actor,
      });
      setFailed(result.failed);
      setSavedAt(new Date());
      if (result.saved) {
        queryClient.setQueryData(setKey, result.saved);
        start(result.saved);
      } else setMustReload(true);
      setAnnounce(
        result.failed.length > 0
          ? "Groups saved, but some group details weren't updated."
          : "Saved.",
      );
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
    if (!baseline || !institutionId) return;
    setSaving(true);
    const left = await writeViewBatches(institutionId, baseline.id, failed);
    setFailed(left);
    setSaving(false);
    setAnnounce(
      left.length > 0
        ? "Some group details still weren't updated."
        : "Group details updated.",
    );
  };

  return {
    baseline,
    body,
    dirty,
    saving,
    error,
    conflict,
    mustReload,
    detailsFailed: failed.length > 0,
    savedAt,
    announce,
    actions,
    save,
    reload,
    retryDetails,
  };
}
