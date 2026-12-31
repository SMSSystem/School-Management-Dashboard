import { BlobMissingError, BlobStoreError } from "../blobStore";
import { browserOnline } from "../connectionStatus";
import { FileOfflineError } from "../fileOffline";
import { RecordFileRefusedError } from "../recordFiles/recordFileDownload";
import { PROBLEM_MESSAGES, ViewerError, offersTryAgain } from "./viewerLogic";

// What the document viewer says when a file won't show (DOCUMENT_VIEWER_SPEC.md section 10). The place's loader
// brings its own words for what it knows (a refusal by the rules, the download limit, the owner's pause), so the
// viewer says exactly what Download says. Only a failure nobody named is reported, quietly, to the console (DV19).

export type ViewerFailure = {
  message: string;
  /** Try again: a slow read, or a failure nobody named, may work the second time. */
  tryAgain: boolean;
  /** Download (when the place allows it): the file is fine, the viewer just can't show it. */
  download: boolean;
  /** An unexpected failure, for reportError with `quiet: true` (DV19). */
  report: boolean;
};

const said = (message: string): ViewerFailure => ({
  message,
  tryAgain: false,
  download: false,
  report: false,
});

export function describeViewerFailure(error: unknown): ViewerFailure {
  if (error instanceof ViewerError) {
    const { problem } = error;
    const tryAgain = offersTryAgain(problem);
    return {
      message: PROBLEM_MESSAGES[problem],
      tryAgain,
      download: !tryAgain && problem !== "removed",
      report: problem === "unexpected",
    };
  }
  if (error instanceof FileOfflineError) return said(error.message);
  if (error instanceof BlobMissingError) return said(PROBLEM_MESSAGES.removed);
  if (
    error instanceof RecordFileRefusedError ||
    error instanceof BlobStoreError
  )
    return said(error.message);
  // Offline, a part of the viewer that was never fetched (pdf.js, a font, a decoder) fails like this (DV15).
  if (!browserOnline()) return said(new FileOfflineError().message);
  return {
    message: PROBLEM_MESSAGES.unexpected,
    tryAgain: true,
    download: false,
    report: true,
  };
}
