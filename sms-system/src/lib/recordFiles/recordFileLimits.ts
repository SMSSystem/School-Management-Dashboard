import { needsBlobStore } from "../documentUpload";
import { formatBytes, limitMb } from "../fileLimits";

// The rules for a record's files, shared by every record that holds several files: lesson notes now, lesson plans next
// (LESSON_PLANS_FEATURE_SPEC.md section 7.4, clean-up C1). The record carries each file's metadata in a list, and each
// file's body is its own document at {collection}/{recordId}/attachment/{fileId}, read only when it is downloaded.
// Pure logic with the limits passed in, so each record keeps its own limits and wording (lessonNoteFiles.ts binds the
// lesson-note ones).

/** A record's file limits, and the word used for the record in messages ("note", "plan"). */
export type RecordFileLimits = {
  /** Mirrors the rules' cap on the record's file list. */
  maxFiles: number;
  /** Enforced here only: rules cannot sum a list. */
  maxTotalBytes: number;
  noun: string;
};

export const newRecordFileId = (): string => crypto.randomUUID();

const totalMb = (limits: RecordFileLimits) => limitMb(limits.maxTotalBytes);

/** Why one more file cannot be added to a record holding `current`, or null when it can. */
export function validateRecordFile(
  current: readonly { size: number }[],
  file: { size: number },
  limits: RecordFileLimits,
): string | null {
  if (current.length >= limits.maxFiles) {
    return `A ${limits.noun} can have at most ${limits.maxFiles} files.`;
  }
  const total = current.reduce((sum, f) => sum + f.size, 0) + file.size;
  if (total > limits.maxTotalBytes) {
    return `A ${limits.noun}'s files can total at most ${totalMb(limits)}MB.`;
  }
  return null;
}

/** How much of a record's total is used, for the form's meter. Based on size, since size usually runs out first. */
export function recordFileMeterPercent(
  usedBytes: number,
  limits: RecordFileLimits,
): number {
  return Math.min(100, Math.round((usedBytes / limits.maxTotalBytes) * 100));
}

/** The form's meter: "4 of 12 files · 6.2 MB of 15 MB (41% used)". */
export function recordFileMeterLabel(
  fileCount: number,
  usedBytes: number,
  limits: RecordFileLimits,
): string {
  return (
    `${fileCount} of ${limits.maxFiles} files · ${formatBytes(usedBytes)} of ${totalMb(limits)} MB ` +
    `(${recordFileMeterPercent(usedBytes, limits)}% used)`
  );
}

/** While saving: "Uploading 3 of 9 (33%)", where the number is the files finished so far. */
export function uploadProgressLabel(done: number, total: number): string {
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return `Uploading ${done} of ${total} (${percent}%)`;
}

export type SkippedFile = { fileName: string; reason: string };

/**
 * What became of the files someone chose, or null when all of them were added. One
 * file refused on its own keeps its plain reason; otherwise the refused files are
 * named, grouped by reason: "Added 2 files. Not added: a.pdf, b.pdf (a note can have
 * at most 12 files)."
 */
export function addedFilesMessage(
  addedCount: number,
  skipped: readonly SkippedFile[],
): string | null {
  if (skipped.length === 0) return null;
  if (addedCount === 0 && skipped.length === 1) return skipped[0].reason;
  const byReason = new Map<string, string[]>();
  for (const { fileName, reason } of skipped)
    byReason.set(reason, [...(byReason.get(reason) ?? []), fileName]);
  const parts =
    addedCount > 0
      ? [`Added ${addedCount} ${addedCount === 1 ? "file" : "files"}.`]
      : [];
  for (const [reason, names] of byReason) {
    const plain =
      reason.charAt(0).toLowerCase() + reason.slice(1).replace(/\.$/, "");
    parts.push(`Not added: ${names.join(", ")} (${plain}).`);
  }
  return parts.join(" ");
}

/** Added to a budget refusal when the same save also removes files (see commitWithBlobs). */
export const saveRemovalFirstHint = (noun: string): string =>
  `Files you removed are not freed until the ${noun} is saved: save the removal first, then add the new files.`;

export type FileChangePlan = {
  /** Document ids to create (the new files). */
  setIds: string[];
  /** Document ids to delete (files the person removed). */
  deleteIds: string[];
  /** The record's file id list after the save: the kept files, then the new ones. */
  attachmentIds: string[];
};

/** What a save changes: which file documents to write and delete, and the record's new id list. */
export function planFileChanges(input: {
  existingIds: readonly string[];
  keptIds: readonly string[];
  addedIds: readonly string[];
}): FileChangePlan {
  const kept = input.existingIds.filter((id) => input.keptIds.includes(id));
  return {
    setIds: [...input.addedIds],
    deleteIds: input.existingIds.filter((id) => !input.keptIds.includes(id)),
    attachmentIds: [...kept, ...input.addedIds],
  };
}

/**
 * Which of these files can have a Realtime Database key to look up. Reading a file's
 * document downloads any inline body with it, so a file known to be small is skipped.
 * A size of 0 means unknown (older records can read back as 0), so it is looked up.
 */
export function blobLookupIds(
  files: readonly { id: string; size: number }[],
  ids: readonly string[],
): string[] {
  return ids.filter((id) => {
    const size = files.find((f) => f.id === id)?.size ?? 0;
    return size === 0 || needsBlobStore(size);
  });
}
