// The list of files a student builds before handing in (SUBMISSION_FILES_SPEC.md sections 3, 5.1, 11.2 and 11.3,
// PR D1): how many fit, what stops the list being submitted, each row's state while it uploads, and the words read
// out. Pure, no Firebase and no DOM, so it is unit-tested on its own. usePickedSubmissionFiles.ts keeps the list;
// the upload itself is uploadWrites.ts, which checks every limit again.

import {
  formatBytes,
  RECORD_FILES_MAX,
  SUBMISSION_FILE_BYTES,
  SUBMISSION_TOTAL_BYTES,
} from "../fileLimits";
import {
  FILE_TOO_BIG_MESSAGE,
  TOO_MANY_FILES_MESSAGE,
  totalBytesOf,
} from "./uploadPlan";

/** One file in the list. */
export type PickedFile = {
  id: string;
  /** The file as picked, or, once a photo is compressed and the copy is smaller, the copy (section 5.1). */
  file: File;
  /** The size before compression, when the file kept is the compressed copy. Shown in the list, never stored. */
  compressedFrom?: number;
  /** True while the file's type is checked and, for a photo, while it is made smaller. */
  preparing: boolean;
  /** Why this file can't be handed in (its type or its size). It must be removed before Submit. */
  problem?: string;
  /** True for the moment a removed row fades out (section 11.4); it no longer counts as part of the list. */
  leaving?: boolean;
};

/** The files that count: every row but those fading out after Remove. */
export const activeFiles = (list: readonly PickedFile[]): PickedFile[] =>
  list.filter((f) => !f.leaving);

/**
 * Where focus goes after Remove (section 11.3): the next file's row, else the previous one, or null for an empty list
 * (the page then focuses Choose files). Rows already fading out are skipped.
 */
export function focusTargetAfterRemove(
  list: readonly PickedFile[],
  removedId: string,
): string | null {
  const active = activeFiles(list);
  const at = active.findIndex((f) => f.id === removedId);
  if (at < 0) return null;
  return (active[at + 1] ?? active[at - 1])?.id ?? null;
}

/** Whether the list holds exactly these files, in this order: Retry may resend them only then. */
export function sameFiles(
  list: readonly PickedFile[],
  files: readonly File[] | null,
): boolean {
  const active = activeFiles(list);
  return (
    files !== null &&
    active.length === files.length &&
    active.every((f, i) => f.file === files[i])
  );
}

export const WAIT_FOR_FILES_MESSAGE =
  "Wait a moment while the files are checked and the photos made smaller.";
export const REMOVE_PROBLEM_FILES_MESSAGE =
  "Remove the files marked with a problem, then submit.";

/** How many of the incoming files fit in a list of this length (S7), and the message when some are left out. */
export function roomFor(
  listLength: number,
  incoming: number,
): { take: number; problem: string | null } {
  const free = Math.max(0, RECORD_FILES_MAX - listLength);
  return incoming > free
    ? { take: free, problem: TOO_MANY_FILES_MESSAGE }
    : { take: incoming, problem: null };
}

/** A ready file's size problem: one file is at most 5 MB (S1). */
export const fileSizeProblem = (size: number): string | null =>
  size > SUBMISSION_FILE_BYTES ? FILE_TOO_BIG_MESSAGE : null;

/** Why the list can't be submitted yet, or null. An empty list is not a problem: Submit is simply off. */
export function listProblem(all: readonly PickedFile[]): string | null {
  const list = activeFiles(all);
  if (list.some((f) => f.preparing)) return WAIT_FOR_FILES_MESSAGE;
  if (list.some((f) => f.problem)) return REMOVE_PROBLEM_FILES_MESSAGE;
  if (list.length > RECORD_FILES_MAX) return TOO_MANY_FILES_MESSAGE;
  if (totalBytesOf(list.map((f) => f.file)) > SUBMISSION_TOTAL_BYTES)
    return TOO_MANY_FILES_MESSAGE;
  return null;
}

/** "compressed from 4.2 MB", for a photo whose smaller copy is kept. */
export const compressedNote = (from: number): string =>
  `compressed from ${formatBytes(from)}`;

// ── While the files are sent ──

export type SendState = {
  state: "waiting" | "uploading" | "done";
  percent: number;
};

/**
 * Each file's place in the upload. Files are sent one after another, in the list's order (uploadPlan.planChunks), so a
 * file is done once the bytes sent reach the sizes of it and every file before it.
 */
export function fileSendStates(
  sizes: readonly number[],
  sentBytes: number,
): SendState[] {
  let start = 0;
  return sizes.map((size) => {
    const end = start + size;
    const sent = Math.min(Math.max(sentBytes - start, 0), size);
    start = end;
    if (sent >= size) return { state: "done", percent: 100 };
    if (sent <= 0) return { state: "waiting", percent: 0 };
    return { state: "uploading", percent: Math.floor((sent / size) * 100) };
  });
}

/** How many files are fully sent. */
export const filesSent = (
  sizes: readonly number[],
  sentBytes: number,
): number =>
  fileSendStates(sizes, sentBytes).filter((s) => s.state === "done").length;

/** The overall bar's text for a screen reader: "3 of 7 files, 40%" (section 11.3). */
export function progressText(
  sizes: readonly number[],
  sentBytes: number,
  totalBytes: number,
): string {
  const percent =
    totalBytes > 0 ? Math.floor((sentBytes / totalBytes) * 100) : 0;
  return `${filesSent(sizes, sentBytes)} of ${sizes.length} files, ${percent}%`;
}

/** The milestone the live region announces when another file finishes: "File 3 of 7 uploaded". */
export const fileMilestone = (done: number, count: number): string =>
  `File ${done} of ${count} uploaded`;

// ── What a row says ──

/** A row's state in words, for the row itself and its screen-reader text. */
export function rowStateText(file: PickedFile, send: SendState | null): string {
  if (send) {
    if (send.state === "done") return "uploaded";
    if (send.state === "uploading") return `uploading, ${send.percent}%`;
    return "waiting";
  }
  if (file.preparing)
    return file.file.type.startsWith("image/")
      ? "making the photo smaller"
      : "checking";
  if (file.problem) return "can't be handed in";
  return "ready";
}

/** A row read out as "{name}, {size}, {state}" (section 11.3). */
export const rowLabel = (file: PickedFile, send: SendState | null): string =>
  `${file.file.name}, ${formatBytes(file.file.size)}, ${rowStateText(file, send)}`;
