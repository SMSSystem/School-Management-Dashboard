import type { NoteFileRef } from "./noteFileStore";
import {
  classifyRecordFileFailure,
  fetchRecordFile,
  loadRecordFile,
  RecordFileRefusedError,
  saveRecordFile,
} from "./recordFiles/recordFileDownload";

// Reading a lesson plan's files (LESSON_PLANS_FEATURE_SPEC.md section 7.4): the shared record-file downloads, bound to
// lesson plans. A plan's copies on this device are kept under `lessonPlans/{planId}`, so they never meet a note's
// (noteFileStore.ts). Large files are counted against the school's download allowance before they are read.

/** The rules refused the file: only staff who may read the plan read its files. */
class PlanFileRefusedError extends RecordFileRefusedError {
  constructor() {
    super("You can't open this plan's files.");
    this.name = "PlanFileRefusedError";
  }
}

const deviceRecordId = (planId: string) => `lessonPlans/${planId}`;

/** This device's copy of a plan's file if it has one, otherwise from Firebase, keeping a copy for next time. */
export function loadPlanFile(
  uid: string,
  institutionId: string,
  planId: string,
  file: NoteFileRef,
): Promise<Blob> {
  return loadRecordFile(uid, deviceRecordId(planId), file, () =>
    fetchRecordFile(institutionId, "lessonPlans", planId, file.id, {
      strictCounter: true,
      refused: () => new PlanFileRefusedError(),
      missingMessage: "This plan's file is no longer available.",
    }),
  );
}

/** One file, as a download: hands it to the browser and records that it was downloaded. */
export async function downloadPlanFile(
  uid: string,
  institutionId: string,
  planId: string,
  file: NoteFileRef,
): Promise<void> {
  await saveRecordFile(
    uid,
    deviceRecordId(planId),
    file,
    await loadPlanFile(uid, institutionId, planId, file),
  );
}

export const classifyPlanFileFailure = classifyRecordFileFailure;
export { deviceRecordId as planFileRecordId };
