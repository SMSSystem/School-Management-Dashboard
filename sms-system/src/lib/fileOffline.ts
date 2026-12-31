// The one message for a file that can't be had offline (DOCUMENT_VIEWER_SPEC.md DV13, DV15, DV32): a file with no copy
// on this device, or a part of the viewer that was never fetched. One cause, one message, because the person can do the
// same thing either way. The file loader (recordFiles/recordFileDownload.ts) throws it at once rather than waiting for
// Firebase to give up, so View, Download and Download all each say it, and Download all stops its run on it.

export const FILE_OFFLINE_MESSAGE =
  "You're offline. Open this file again when you're back online.";

export class FileOfflineError extends Error {
  constructor() {
    super(FILE_OFFLINE_MESSAGE);
    this.name = "FileOfflineError";
  }
}
