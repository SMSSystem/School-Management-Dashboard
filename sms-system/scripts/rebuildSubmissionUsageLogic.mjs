// The pure part of rebuild-submission-file-usage.mjs: its flags, each school's sum from the upload records, and how
// far each counter is off. Kept apart from the Firestore calls so the tests can run it.
import {
  institutionOfPath,
  isSubmissionChild,
} from "./sweepSubmissionFilesLogic.mjs";

/** The script's flags, as { opts }, { help: true } or { error }. Never exits, so it can be tested. */
export function parseRebuildArgs(argv) {
  const opts = { keyPath: null, live: false };
  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") return { help: true };
    if (arg === "--live") opts.live = true;
    else if (arg.startsWith("--key="))
      opts.keyPath = arg.slice("--key=".length);
    else return { error: `Unrecognized argument: ${arg}` };
  }
  return { opts };
}

/** Each school's bytes: the sum of totalBytes over its upload records, whatever their status (section 4.5). */
export function sumUploads(uploads) {
  const sums = new Map();
  for (const { path, totalBytes } of uploads) {
    // Only submission uploads count; another collection named "uploads" is not on these counters.
    if (!isSubmissionChild(path, "uploads")) continue;
    const id = institutionOfPath(path);
    const n = Number.isFinite(totalBytes) && totalBytes > 0 ? totalBytes : 0;
    sums.set(id, (sums.get(id) ?? 0) + n);
  }
  return sums;
}

/**
 * Every counter's change: each school with uploads or a counter, then the global one (key "*"), as
 * { id, before, after, diff }. A school with a counter but no uploads comes out at 0.
 */
export function counterChanges(counters, sums) {
  const ids = [...new Set([...counters.keys(), ...sums.keys()])]
    .filter((id) => id !== "*")
    .sort();
  const rows = ids.map((id) => {
    const before = counters.get(id) ?? 0;
    const after = sums.get(id) ?? 0;
    return { id, before, after, diff: after - before };
  });
  const before = counters.get("*") ?? 0;
  const after = rows.reduce((n, r) => n + r.after, 0);
  rows.push({ id: "*", before, after, diff: after - before });
  return rows;
}
