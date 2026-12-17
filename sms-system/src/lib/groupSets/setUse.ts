import {
  arrayRemove,
  arrayUnion,
  doc,
  type WriteBatch,
} from "firebase/firestore";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import {
  auditFor,
  groupSetAuditDetail,
  newSetStamps,
  type Actor,
  type GroupSetScope,
} from "./saveGroupSet";
import { GROUP_SET_LIMITS } from "./types";
import { oneOffSetId } from "./setUseLogic";

// Which assignments use a set (GROUP_WORK_SPEC.md GW24, PR W2b1). A reusable set lists them in assignmentIds, changed
// in the batch that saves or deletes a group assignment; lastAssignmentChange names the id, as the rules can't pick
// it out of the list. A set for one assignment names it in assignmentId instead, and is made in that assignment's own
// save batch, with a fixed id.

/** Adds (or removes) the assignment on a reusable set's list of the assignments that use it. */
export function addSetUse(
  batch: WriteBatch,
  institutionId: string,
  setId: string,
  assignmentId: string,
  add: boolean,
): void {
  batch.update(institutionDoc(institutionId, "groupSets", setId), {
    assignmentIds: add ? arrayUnion(assignmentId) : arrayRemove(assignmentId),
    lastAssignmentChange: assignmentId,
  });
}

/** Makes the empty set for one assignment, named after it, with its audit entry ("Set up groups" fills it). */
export function addOneOffSet(
  batch: WriteBatch,
  p: {
    institutionId: string;
    assignmentId: string;
    scope: GroupSetScope;
    title: string;
    actor: Actor;
  },
): string {
  const setId = oneOffSetId(p.assignmentId);
  const name = p.title.trim().slice(0, GROUP_SET_LIMITS.setName) || "Groups";
  batch.set(institutionDoc(p.institutionId, "groupSets", setId), {
    institutionId: p.institutionId,
    ...p.scope,
    kind: "assignment",
    assignmentId: p.assignmentId,
    name,
    groups: [],
    memberGroup: {},
    ...newSetStamps(p.actor),
  });
  batch.set(
    doc(institutionCollection(p.institutionId, "audit_log")),
    auditFor(
      p.institutionId,
      setId,
      name,
      p.actor,
      groupSetAuditDetail("created", name, 0, 0),
    ),
  );
  return setId;
}
