import { deleteField, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { queryClient } from "@/lib/queryClient";
import { commitWithBlob, deleteBlob } from "@/lib/blobStore";
import { assignmentAttachmentFields, type AssignmentFile } from "@/lib/assignmentFile";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import type { AssignmentFormRecord } from "@/lib/assignmentFormLogic";
import {
  planGroupWork,
  type GroupWorkChoice,
  type GroupWorkPlan,
  type StoredGroupWork,
} from "@/lib/assignmentGroupWork";
import { addOneOffSet, addSetUse } from "@/lib/groupSets/setUse";
import { deleteGroupSet, readSet, type Actor, type GroupSetScope } from "@/lib/groupSets/saveGroupSet";

/** A group assignment's choice (PR W2b1): what the form holds, the set's scope, and who saves. */
export type GroupWorkSave = { choice: GroupWorkChoice; scope: GroupSetScope; actor: Actor };

/** The assignment's groupWork field for the plan, if it changes. */
function groupWorkField(plan: GroupWorkPlan): Record<string, unknown> {
  if (!plan.field) return {};
  return { groupWork: plan.field === "remove" ? deleteField() : plan.field };
}

/** This assignment's own set, once no longer used: removed with its views. A failure leaves it for the list page. */
async function dropOneOffSet(institutionId: string, setId: string, actor: Actor): Promise<void> {
  const set = await readSet(institutionId, setId).catch(() => null);
  if (set) await deleteGroupSet({ institutionId, set, actor }).catch(() => undefined);
}

// The one write of the assignment form (components/forms/AssignmentForm): adding or updating the assignment
// with its attachment. The form keeps the checks before it, the error message after a failure and closing the
// form; the sequence below is moved as it was, because the order is the point: a file over 500KB is uploaded
// first, and the file the save replaces is removed only after it succeeded.
export async function saveAssignment({
  institutionId,
  uid,
  role,
  type,
  data,
  updateId,
  payload,
  attachment,
  attachmentChanged,
  setUploading,
  group,
}: {
  institutionId: string;
  uid: string;
  role: string | null;
  type: "create" | "update";
  data: AssignmentFormRecord | undefined;
  updateId: unknown;
  payload: Record<string, unknown>;
  attachment: AssignmentFile | null;
  attachmentChanged: boolean;
  setUploading: (uploading: boolean) => void;
  /** Set only when the form offers Group assignment and its settings aren't locked. */
  group?: GroupWorkSave;
}): Promise<void> {
  // The stored large file this save replaces or removes (its key is on the
  // assignment already). It is deleted from the Realtime Database only after
  // the save succeeds.
  let plan: GroupWorkPlan | null = null;
  const oldBlobKey =
    type === "update" && attachmentChanged
      ? ((data?.attachmentBlobKey as string | undefined) ?? null)
      : null;

  // A file over 500KB chosen in this form is uploaded first and the
  // assignment then points at it; if the save fails the upload is taken back
  // out (see commitWithBlob). A kept or small file never touches the database.
  await commitWithBlob(
    institutionId,
    attachmentChanged ? attachment : null,
    uid,
    async (blobKey) => {
      const fields = assignmentAttachmentFields(attachment, blobKey, type === "update");
      // One batch: the assignment, and for a group assignment its set's list or its own new set, whose rules check
      // each other with getAfter (GROUP_WORK_SPEC.md GW24).
      const ref =
        type === "create"
          ? doc(institutionCollection(institutionId, "assignments"))
          : institutionDoc(institutionId, "assignments", updateId as string);
      plan = group
        ? planGroupWork(ref.id, data?.groupWork as StoredGroupWork, group.choice)
        : null;
      const batch = writeBatch(db);
      const groupFields = plan ? groupWorkField(plan) : {};
      if (type === "create") {
        batch.set(ref, {
          ...payload,
          ...fields,
          ...groupFields,
          createdBy: uid,
          createdByRole: role ?? "",
          createdAt: serverTimestamp(),
        });
      } else {
        batch.update(ref, { ...payload, ...fields, ...groupFields });
      }
      if (group && plan) {
        if (plan.makeOneOff)
          addOneOffSet(batch, {
            institutionId,
            assignmentId: ref.id,
            scope: group.scope,
            title: String(payload.title ?? ""),
            actor: group.actor,
          });
        if (plan.addTo) addSetUse(batch, institutionId, plan.addTo, ref.id, true);
        if (plan.removeFrom) addSetUse(batch, institutionId, plan.removeFrom, ref.id, false);
      }
      await batch.commit();
    },
    setUploading,
  );
  if (oldBlobKey) void deleteBlob(institutionId, oldBlobKey);
  // Set inside the batch's callback, where the new assignment's id is made.
  const saved = plan as GroupWorkPlan | null;
  if (group && saved?.dropOneOff) await dropOneOffSet(institutionId, saved.dropOneOff, group.actor);
  // The sets' "Used by" counts and the editor's checks read the lists just changed.
  if (group && saved?.field) void queryClient.invalidateQueries({ queryKey: ["groupSets", institutionId] });
}
