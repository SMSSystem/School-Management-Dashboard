import type { ProcessedDocument } from "./documentUpload";
import { RECORD_FILES_MAX, RECORD_TOTAL_BYTES } from "./fileLimits";
import {
  planFileChanges,
  recordFileMeterLabel,
  validateRecordFile,
  type RecordFileLimits,
} from "./recordFiles/recordFileLimits";
import type { LessonPlanFile } from "@/types/lessonPlans";

// A lesson plan's files (LESSON_PLANS_FEATURE_SPEC.md section 7.4, L7): the same limits as a lesson note's, through
// the shared record-files module (recordFiles/), and what a save writes. Pure; downloads are in lessonPlanFileDownload.ts.

/** 12 files and 15 MB in all, as lesson notes (L7); mirrors firestore.rules' attachments.size() cap. */
export const LESSON_PLAN_FILE_LIMITS: RecordFileLimits = {
  maxFiles: RECORD_FILES_MAX,
  maxTotalBytes: RECORD_TOTAL_BYTES,
  noun: "plan",
};

export const validatePlanFile = (
  current: readonly { size: number }[],
  file: { size: number },
): string | null => validateRecordFile(current, file, LESSON_PLAN_FILE_LIMITS);

export const planFileMeterLabel = (fileCount: number, usedBytes: number) =>
  recordFileMeterLabel(fileCount, usedBytes, LESSON_PLAN_FILE_LIMITS);

/** A file picked in the editor and not yet saved. */
export type AddedPlanFile = ProcessedDocument & { id: string };

/** The editor's files: those the plan already has, which of them stay, and the new ones. */
export type PlanFileEdit = {
  existing: readonly LessonPlanFile[];
  keptIds: readonly string[];
  added: readonly AddedPlanFile[];
};

export const NO_FILE_EDIT: PlanFileEdit = {
  existing: [],
  keptIds: [],
  added: [],
};

/** The files a plan opens with in the editor: all kept, none added. */
export const fileEditFrom = (
  existing: readonly LessonPlanFile[] | undefined,
): PlanFileEdit => ({
  existing: existing ?? [],
  keptIds: (existing ?? []).map((f) => f.id),
  added: [],
});

/** The files the plan will hold after this save, in order: those kept, then the new. */
export function planFilesAfter(edit: PlanFileEdit): LessonPlanFile[] {
  return [
    ...edit.existing.filter((f) => edit.keptIds.includes(f.id)),
    ...edit.added.map(({ id, fileName, mimeType, size }) => ({
      id,
      fileName,
      mimeType,
      size,
    })),
  ];
}

/** Whether the files differ from what is saved: something removed or added. */
export const fileEditChanged = (edit: PlanFileEdit) =>
  edit.added.length > 0 || edit.keptIds.length !== edit.existing.length;

/** The saved plan's file fields and the attachment documents this save writes and deletes. */
export function planFileWrite(edit: PlanFileEdit) {
  const change = planFileChanges({
    existingIds: edit.existing.map((f) => f.id),
    keptIds: edit.keptIds,
    addedIds: edit.added.map((f) => f.id),
  });
  const after = planFilesAfter(edit);
  return {
    attachments: change.attachmentIds.map(
      (id) => after.find((f) => f.id === id) as LessonPlanFile,
    ),
    attachmentIds: change.attachmentIds,
    deleteIds: change.deleteIds,
  };
}
