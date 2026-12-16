// The pure part of sweep-submission-files.mjs: which uploads are stale, which old records go whole and which attempts
// go alone, and the totals it prints. Kept apart from the Firestore calls so the tests can run it.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** A pending upload is abandoned once a day has passed since it started (the rules' createdAt + 24 h, section 4.4). */
export const PENDING_EXPIRES_MS = 24 * HOUR_MS;

/** A student's hourly upload gate unused this long is deleted; the app makes a new one on the next upload (S41). */
export const GATE_UNUSED_MS = 182 * DAY_MS;

/** True when an upload should go: every superseded one, and a pending one past its 24 hours. */
export function isStaleUpload({ status, createdAtMs }, nowMs) {
  if (status === "superseded") return true;
  return (
    status === "pending" &&
    Number.isFinite(createdAtMs) &&
    createdAtMs + PENDING_EXPIRES_MS <= nowMs
  );
}

/** The institution id in a document path under institutions/{id}/..., or null. */
export function institutionOfPath(path) {
  const parts = path.split("/");
  return parts[0] === "institutions" && parts[1] ? parts[1] : null;
}

/**
 * True only for a document directly in a submission's `kind` subcollection, a student's or a group's (PR W2a):
 * institutions/{i}/assignments/{a}/(submissions|groupSubmissions)/{s}/{kind}/{id}. The collection-group queries on
 * "attempts" and "uploads" would also find other collections with those names, such as an exam's attempts.
 */
export function isSubmissionChild(path, kind) {
  const p = path.split("/");
  return (
    p.length === 8 &&
    p[0] === "institutions" &&
    p[2] === "assignments" &&
    (p[4] === "submissions" || p[4] === "groupSubmissions") &&
    p[6] === kind
  );
}

/** Where a submission's tombstone sits, beside it: submissionTombstones, or groupSubmissionTombstones for a group. */
export function tombstoneCollectionOf(submissionCollection) {
  return submissionCollection === "groupSubmissions"
    ? "groupSubmissionTombstones"
    : "submissionTombstones";
}

/**
 * Old records (S41). `attempts` are the attempts past their deleteAt, each { path, submissionPath }; `submissions`
 * maps each submission path to { exists, deleteAtMs }. A submission past its own deleteAt goes whole, with everything
 * under it. Otherwise (it was handed in again later, or is already gone) only those attempts go.
 */
export function planOldRecords(attempts, submissions, nowMs) {
  const whole = new Set();
  const lone = [];
  for (const a of attempts) {
    const sub = submissions.get(a.submissionPath);
    if (
      sub?.exists &&
      Number.isFinite(sub.deleteAtMs) &&
      sub.deleteAtMs <= nowMs
    )
      whole.add(a.submissionPath);
    else lone.push(a.path);
  }
  return { wholeSubmissions: [...whole], loneAttempts: lone };
}

/** An empty set of totals. */
export function emptySweepTotals() {
  return {
    dueSubmissions: 0,
    dueBytes: 0,
    staleUploads: 0,
    staleBytes: 0,
    oldSubmissions: 0,
    oldSubmissionBytes: 0,
    oldAttempts: 0,
    unusedGates: 0,
    skipped: 0,
  };
}

/** The closing line: what was (or would be) removed, and the bytes off the counters. */
export function describeSweep(t, live) {
  const bytes = t.dueBytes + t.staleBytes + t.oldSubmissionBytes;
  return (
    `${t.dueSubmissions} submission(s) with files past their removal date, ${t.staleUploads} superseded or ` +
    `abandoned upload(s), ${t.oldSubmissions} submission record(s) and ${t.oldAttempts} other attempt(s) past ` +
    `their 182 days, ${t.unusedGates} unused upload gate(s); ${bytes} byte(s) ` +
    (t.skipped > 0 ? `(${t.skipped} item(s) skipped, listed above) ` : "") +
    (live
      ? "taken off the counters. Done."
      : "would come off the counters. Add --live to remove them.")
  );
}
