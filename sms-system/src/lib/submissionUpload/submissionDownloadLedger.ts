// What Download all needs to know about a submission's files on this device (SUBMISSION_FILES_SPEC.md section 5.2):
// which were downloaded in this page, and whether each already has an encrypted copy. Unlike lesson notes, nothing here
// goes into noteFileStore.ts, so no record of a minor's files is kept in plain form. The ledger lives in memory: it
// lasts for the open page, which is enough to pick up a stopped run, and goes with the reload after sign-out.

import type { RecordFileLedger } from "@/hooks/useRecordFilesDownloadAll";
import type { BulkFile } from "@/lib/recordFiles/recordFileBulkDownload";

type Ledger = { clickedAt?: number; downloaded: Record<string, true> };
const ledgers = new Map<string, Ledger>();
const ledgerKey = (uid: string, recordId: string) => `${uid}/${recordId}`;

const read = (uid: string, recordId: string): Ledger =>
  ledgers.get(ledgerKey(uid, recordId)) ?? { downloaded: {} };

/** The record id Download all uses for a submission's upload. */
export const submissionRecordId = (uploadId: string): string =>
  `submissions/${uploadId}`;

/** A Download all file's id is its index in the submission. */
export const submissionBulkId = (index: number): string => String(index);

/** The ledger and device-copy check for one upload's files. Make it once per upload: the hook expects a stable store. */
export function submissionFileLedger(uploadId: string): RecordFileLedger {
  return {
    readLedger: async (uid, recordId) => read(uid, recordId),
    hasStoredFiles: async (uid, _recordId, files: readonly BulkFile[]) => {
      const { hasCachedFiles } = await import("./submissionFileCache");
      return hasCachedFiles(
        uid,
        files.map((f) => ({ uploadId, index: Number(f.id), size: f.size })),
      );
    },
    markClicked: async (uid, recordId) => {
      ledgers.set(ledgerKey(uid, recordId), {
        ...read(uid, recordId),
        clickedAt: Date.now(),
      });
    },
    markDownloaded: async (uid, recordId, fileIds) => {
      const ledger = read(uid, recordId);
      const downloaded = { ...ledger.downloaded };
      for (const id of fileIds) downloaded[id] = true;
      ledgers.set(ledgerKey(uid, recordId), { ...ledger, downloaded });
    },
  };
}

/** No RTDB download limit applies: submission files are read from Firestore (S33). */
export const noDownloadGate = async (): Promise<string | null> => null;

/** Test seam. */
export function clearSubmissionLedgersForTests(): void {
  ledgers.clear();
}
