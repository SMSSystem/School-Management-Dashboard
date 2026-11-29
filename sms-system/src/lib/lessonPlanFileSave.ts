import {
  doc,
  writeBatch,
  type DocumentReference,
  type WriteBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import { commitWithBlobs, deleteBlobs } from "./blobStore";
import {
  attachmentData,
  existingRecordBlobKeys,
} from "./recordFiles/recordFileDocs";
import { blobLookupIds } from "./recordFiles/recordFileLimits";
import { planFileWrite, type PlanFileEdit } from "./lessonPlanFiles";
import type { LessonPlanFile } from "@/types/lessonPlans";

// Saving a lesson plan with its files (LESSON_PLANS_FEATURE_SPEC.md section 7.4), as a lesson note saves its own: a
// large file is uploaded to the Realtime Database first and taken back out if the save fails (commitWithBlobs); the
// plan, its body, its file documents and the audit entry are one batch, so the rules can pair each file with the plan
// (getAfter); and a removed file's stored copy is deleted only after the batch succeeds.

export type PlanFileFields = {
  attachments: LessonPlanFile[];
  attachmentIds: string[];
};

/** How the editor follows a save that uploads large files. */
export type UploadProgress = {
  onUploading?: (uploading: boolean) => void;
  onProgress?: (done: number, total: number) => void;
};

/**
 * Commits one batch for the plan at `planRef`: `fill` adds the plan, body and audit writes (given the plan's new file
 * fields), and this adds the file documents written and deleted. `isNew` skips looking up stored copies a new plan
 * can't have.
 */
export async function commitPlanWithFiles(
  institutionId: string,
  uploadedBy: string,
  planRef: DocumentReference,
  isNew: boolean,
  edit: PlanFileEdit,
  progress: UploadProgress,
  fill: (batch: WriteBatch, files: PlanFileFields) => void,
): Promise<void> {
  const write = planFileWrite(edit);
  const lookupIds = blobLookupIds(edit.existing, write.deleteIds);
  // Read before the batch deletes the documents that hold them.
  const oldBlobKeys =
    !isNew && lookupIds.length > 0
      ? await existingRecordBlobKeys(
          institutionId,
          "lessonPlans",
          planRef.id,
          lookupIds,
        )
      : {};
  await commitWithBlobs(
    institutionId,
    edit.added,
    uploadedBy,
    async (blobKeys) => {
      const batch = writeBatch(db);
      fill(batch, {
        attachments: write.attachments,
        attachmentIds: write.attachmentIds,
      });
      edit.added.forEach((file, i) =>
        batch.set(
          doc(planRef, "attachment", file.id),
          attachmentData(file, blobKeys[i]),
        ),
      );
      write.deleteIds.forEach((id) =>
        batch.delete(doc(planRef, "attachment", id)),
      );
      await batch.commit();
    },
    progress.onUploading,
    progress.onProgress,
  );
  void deleteBlobs(institutionId, Object.values(oldBlobKeys));
}
