// The pure part of convert-legacy-submission-files.mjs (SUBMISSION_FILES_SPEC.md S32, PR C2): its flags, which
// submissions are old, decoding their data URL, the chunks and fields the conversion writes, and the dry-run totals.
// Kept apart from the Firestore calls so the tests can run it. The limits match src/lib/fileLimits.ts (a test pins
// them).

import { parseOrphanArgs } from "./pruneOrphanSubmissionsLogic.mjs";

/** Raw bytes in each chunk (fileLimits.ts SUBMISSION_CHUNK_BYTES). */
export const CHUNK_BYTES = 921_600;
/** Over this, a submission is "large" (fileLimits.ts INLINE_FILE_BYTES). Old inline files never are. */
export const LARGE_OVER_BYTES = 512_000;
/** A school's space for submission files (fileLimits.ts SCHOOL_SUBMISSION_BUDGET). */
export const SCHOOL_BUDGET = 75_000_000;
/** Files are removed 14 days after grading, or at term end if that is sooner (S9). */
export const GRADED_KEEP_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * The script's flags, as { opts }, { help: true } or { error }: the orphan prune's --key, --institution and --live,
 * plus --limit. Never exits, so it can be tested.
 */
export function parseConvertArgs(argv) {
  const isLimit = (arg) => arg.startsWith("--limit=");
  const parsed = parseOrphanArgs(argv.filter((arg) => !isLimit(arg)));
  if (!parsed.opts) return parsed;
  let limit = null;
  for (const arg of argv.filter(isLimit)) {
    limit = Number(arg.slice("--limit=".length));
    if (!Number.isInteger(limit) || limit < 1)
      return {
        error: "--limit must be a whole number of submissions, 1 or more.",
      };
  }
  return { opts: { ...parsed.opts, limit } };
}

/**
 * Is this submission in the old shape, with its file inline? Judged on the fields the dry run reads (never the file
 * itself): a size and no upload. A document the trim script already emptied is caught later, when its data URL is
 * missing.
 */
export function isLegacySubmission(d) {
  return d != null && d.uploadId == null && typeof d.fileSize === "number";
}

/** The bytes and type of a base64 data URL, or null when it is not one. */
export function decodeDataUrl(url) {
  if (typeof url !== "string") return null;
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(url);
  if (!match) return null;
  return {
    mimeType: match[1],
    bytes: new Uint8Array(Buffer.from(match[2], "base64")),
  };
}

/** The chunk ids and byte ranges of one file of `size` bytes: {fileIndex}_{chunkIndex}, as the page writes them. */
export function chunkSlices(size) {
  const slices = [];
  for (let start = 0, i = 0; start < size; start += CHUNK_BYTES, i += 1)
    slices.push({
      id: `0_${i}`,
      start,
      end: Math.min(size, start + CHUNK_BYTES),
    });
  return slices;
}

/**
 * When the files go (S9, S12, S13a, S18): for graded work, 14 days after grading or the term's end, whichever is
 * first (14 days after grading if the term has no end); otherwise the term's end. Null when neither is known.
 */
export function filesDeleteAtMs({ gradedAtMs, termEndAtMs }) {
  if (Number.isFinite(gradedAtMs)) {
    const graded = gradedAtMs + GRADED_KEEP_MS;
    return Number.isFinite(termEndAtMs)
      ? Math.min(graded, termEndAtMs)
      : graded;
  }
  return Number.isFinite(termEndAtMs) ? termEndAtMs : null;
}

/**
 * What the conversion writes for one old submission, or why it is left. `sub` is the whole submission document,
 * `assignment` its assignment's termId and termEndAtMs. The upload id is fixed by the attempt number, so a run that
 * stopped part-way writes the same documents again.
 */
export function planConversion(sub, assignment) {
  const file = decodeDataUrl(sub.fileDataUrl);
  if (!file) return { skip: "no file to convert (missing or not a data URL)" };
  const size = file.bytes.length;
  if (size === 0) return { skip: "the file is empty" };
  if (Number.isFinite(sub.fileSize) && sub.fileSize !== size)
    return {
      skip: `the file is ${size} bytes but fileSize says ${sub.fileSize}`,
    };
  if (
    !assignment ||
    typeof assignment.termId !== "string" ||
    !Number.isFinite(assignment.termEndAtMs)
  )
    return { skip: "the assignment has no term or term end" };
  const deleteAtMs = filesDeleteAtMs({
    gradedAtMs: sub.gradedAtMs,
    termEndAtMs: assignment.termEndAtMs,
  });
  const mimeType =
    typeof sub.mimeType === "string" ? sub.mimeType : file.mimeType;
  return {
    uploadId: `legacy-${Number(sub.currentAttemptNumber) || 1}`,
    bytes: file.bytes,
    chunks: chunkSlices(size),
    upload: {
      status: "committed",
      fileSizes: [size],
      totalBytes: size,
      large: size > LARGE_OVER_BYTES,
    },
    fields: {
      fileNames: [
        typeof sub.fileName === "string" && sub.fileName
          ? sub.fileName
          : "submission",
      ],
      fileTypes: [mimeType],
      fileSizes: [size],
      totalBytes: size,
      large: size > LARGE_OVER_BYTES,
      termId: assignment.termId,
      filesDeleteAtMs: deleteAtMs,
      filesRemoved: false,
    },
  };
}

/**
 * One school's dry-run line: what converting adds to its counter, and whether that passes its 75 MB. Old files are
 * small, so S11 still lets them in, but a school past 75 MB would refuse its large work until space is freed.
 */
export function schoolReport({ counterBytes, addBytes }) {
  const after = (Number(counterBytes) || 0) + addBytes;
  return { after, overBudget: after > SCHOOL_BUDGET };
}

/** The totals of many schools, for the closing line. */
export function totalConversion(rows) {
  return rows.reduce(
    (t, r) => ({
      submissions: t.submissions + r.submissions,
      attempts: t.attempts + r.attempts,
      bytes: t.bytes + r.bytes,
      skipped: t.skipped + r.skipped,
      schoolsOverBudget: t.schoolsOverBudget + (r.overBudget ? 1 : 0),
    }),
    { submissions: 0, attempts: 0, bytes: 0, skipped: 0, schoolsOverBudget: 0 },
  );
}

/**
 * About how many writes converting takes: per submission its chunk, the upload record, the submission and the 2
 * counters (5), one more per extra chunk, and 1 per attempt.
 */
export const writesFor = ({ submissions, attempts, bytes }) =>
  submissions * 5 +
  Math.max(0, Math.ceil(bytes / CHUNK_BYTES) - submissions) +
  attempts;
