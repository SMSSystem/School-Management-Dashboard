// The steps of sweep-submission-files.mjs, apart from its flags and printing, so the emulator test
// (rules-tests/submissionSweep.rules.test.ts) can run them against seeded data (SUBMISSION_FILES_SPEC.md section 8,
// S9 and S41; PR E3). Every write is behind `live`.
import { Timestamp } from "firebase-admin/firestore";
import {
  GATE_UNUSED_MS,
  emptySweepTotals,
  institutionOfPath,
  isStaleUpload,
  isSubmissionChild,
  planOldRecords,
  tombstoneCollectionOf,
} from "./sweepSubmissionFilesLogic.mjs";
import { removeUpload } from "./submissionUploadAdmin.mjs";

const PAGE = 200;
const DELETES_PER_BATCH = 400;
const ms = (t) => (t && typeof t.toMillis === "function" ? t.toMillis() : NaN);

/** Something left alone: an upload another clean-up removed first, or a path outside the submissions. */
function skip(t, log, path, reason) {
  t.skipped += 1;
  log.push({ step: "skipped", path, reason });
}

async function deleteAll(db, refs) {
  for (let i = 0; i < refs.length; i += DELETES_PER_BATCH) {
    const batch = db.batch();
    for (const ref of refs.slice(i, i + DELETES_PER_BATCH)) batch.delete(ref);
    await batch.commit();
  }
}

/** Step 1, one submission: its upload and chunks go, with filesRemoved set in the record's batch. */
async function sweepOneDue(db, institutionId, sub, live, t, log) {
  const uploadId = sub.get("uploadId");
  const upload = uploadId
    ? await sub.ref.collection("uploads").doc(uploadId).get()
    : null;
  const totalBytes = Number(upload?.get("totalBytes") ?? 0);
  t.dueSubmissions += 1;
  t.dueBytes += totalBytes;
  log.push({ step: "due", path: sub.ref.path, bytes: totalBytes });
  if (!live) return;
  const mark = (batch) => batch.update(sub.ref, { filesRemoved: true });
  if (!upload?.exists) await sub.ref.update({ filesRemoved: true });
  else if (
    !(await removeUpload(
      db,
      institutionId,
      { ref: upload.ref, totalBytes },
      mark,
    ))
  )
    skip(t, log, upload.ref.path, "already removed");
}

/**
 * Step 1: one school's submissions whose files are past their date, paged, as Free space now finds them: the students'
 * and then the groups' (PR W2a).
 */
async function sweepDueFiles(db, institutionId, now, live, t, log) {
  for (const collectionId of ["submissions", "groupSubmissions"])
    await sweepDueIn(db, collectionId, institutionId, now, live, t, log);
}

async function sweepDueIn(db, collectionId, institutionId, now, live, t, log) {
  let last = null;
  for (;;) {
    let q = db
      .collectionGroup(collectionId)
      .where("institutionId", "==", institutionId)
      .where("filesRemoved", "==", false)
      .where("filesDeleteAt", "<=", now)
      .select("uploadId", "filesDeleteAt")
      .limit(PAGE);
    // Always after the last one seen, so a submission whose removal failed is not met again in a loop.
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    for (const sub of snap.docs)
      await sweepOneDue(db, institutionId, sub, live, t, log);
    if (snap.size < PAGE) return;
    last = snap.docs[snap.docs.length - 1];
  }
}

/** Step 2: superseded uploads and pending ones past 24 hours, with the assignment's gate freed when it names one. */
async function sweepStaleUploads(db, only, nowMs, live, t, log) {
  const snap = await db
    .collectionGroup("uploads")
    .where("status", "in", ["superseded", "pending"])
    .select("status", "createdAt", "totalBytes")
    .get();
  for (const doc of snap.docs) {
    if (!isSubmissionChild(doc.ref.path, "uploads")) {
      skip(t, log, doc.ref.path, "not a submission upload");
      continue;
    }
    const institutionId = institutionOfPath(doc.ref.path);
    if (only && institutionId !== only) continue;
    const status = doc.get("status");
    if (
      !isStaleUpload({ status, createdAtMs: ms(doc.get("createdAt")) }, nowMs)
    )
      continue;
    const totalBytes = Number(doc.get("totalBytes") ?? 0);
    t.staleUploads += 1;
    t.staleBytes += totalBytes;
    log.push({ step: "stale", path: doc.ref.path, status, bytes: totalBytes });
    if (!live) continue;
    const gateRef = doc.ref.parent.parent.collection("uploadGate").doc("state");
    const gate = await gateRef.get();
    const freeGate = (batch) => {
      if (gate.exists && gate.get("pendingUploadId") === doc.id)
        batch.update(gateRef, { pendingUploadId: null });
    };
    const removed = await removeUpload(
      db,
      institutionId,
      { ref: doc.ref, totalBytes },
      freeGate,
    );
    if (!removed) skip(t, log, doc.ref.path, "already removed");
  }
}

/** Step 3, one submission past its deleteAt: its uploads (bytes off the counters), then it whole, and its tombstone. */
async function removeOldSubmission(db, path, live, t, log) {
  const subRef = db.doc(path);
  const institutionId = institutionOfPath(path);
  const uploads = await subRef.collection("uploads").select("totalBytes").get();
  const bytes = uploads.docs.reduce(
    (n, u) => n + Number(u.get("totalBytes") ?? 0),
    0,
  );
  t.oldSubmissions += 1;
  t.oldSubmissionBytes += bytes;
  log.push({ step: "old-submission", path, uploads: uploads.size, bytes });
  if (!live) return;
  for (const u of uploads.docs) {
    const removed = await removeUpload(db, institutionId, {
      ref: u.ref,
      totalBytes: Number(u.get("totalBytes") ?? 0),
    });
    if (!removed) skip(t, log, u.ref.path, "already removed");
  }
  // The tombstone sits beside the submissions: assignments/{a}/submissionTombstones/{studentId}, or a group's in
  // groupSubmissionTombstones/{groupId}.
  const tombstone = subRef.parent.parent
    .collection(tombstoneCollectionOf(subRef.parent.id))
    .doc(subRef.id);
  await db.recursiveDelete(subRef);
  await tombstone.delete();
}

/** Step 3: records past their 182-day deleteAt (S41), found through the attempts index. */
async function sweepOldRecords(db, only, now, live, t, log) {
  const snap = await db
    .collectionGroup("attempts")
    .where("deleteAt", "<=", now)
    .select("deleteAt")
    .get();
  for (const d of snap.docs)
    if (!isSubmissionChild(d.ref.path, "attempts"))
      skip(t, log, d.ref.path, "not a submission attempt");
  const attempts = snap.docs
    .filter((d) => isSubmissionChild(d.ref.path, "attempts"))
    .filter((d) => !only || institutionOfPath(d.ref.path) === only)
    .map((d) => ({
      path: d.ref.path,
      submissionPath: d.ref.parent.parent.path,
    }));
  const subRefs = [...new Set(attempts.map((a) => a.submissionPath))].map((p) =>
    db.doc(p),
  );
  const subs = new Map();
  if (subRefs.length > 0) {
    const snaps = await db.getAll(...subRefs, { fieldMask: ["deleteAt"] });
    for (const s of snaps)
      subs.set(s.ref.path, {
        exists: s.exists,
        deleteAtMs: ms(s.get("deleteAt")),
      });
  }
  const plan = planOldRecords(attempts, subs, now.toMillis());

  for (const path of plan.wholeSubmissions)
    await removeOldSubmission(db, path, live, t, log);

  t.oldAttempts += plan.loneAttempts.length;
  for (const path of plan.loneAttempts) log.push({ step: "old-attempt", path });
  if (live)
    await deleteAll(
      db,
      plan.loneAttempts.map((p) => db.doc(p)),
    );
}

/** Step 4: one school's hourly upload gates unused for 182 days. */
async function sweepUnusedGates(db, institutionId, nowMs, live, t, log) {
  const cutoff = Timestamp.fromMillis(nowMs - GATE_UNUSED_MS);
  const snap = await db
    .collection(`institutions/${institutionId}/submissionUploadGates`)
    .where("lastStartAt", "<=", cutoff)
    .select()
    .get();
  t.unusedGates += snap.size;
  for (const d of snap.docs) log.push({ step: "gate", path: d.ref.path });
  if (live)
    await deleteAll(
      db,
      snap.docs.map((d) => d.ref),
    );
}

/**
 * The whole sweep, in order: due files and unused gates per school in `institutionIds`, and stale uploads and old
 * records across them (only `institution`'s when given). Returns the totals and one item per thing found.
 */
export async function runSweep(
  db,
  { institutionIds, institution = null, live, now },
) {
  const nowMs = now.toMillis();
  const t = emptySweepTotals();
  const log = [];
  for (const id of institutionIds)
    await sweepDueFiles(db, id, now, live, t, log);
  await sweepStaleUploads(db, institution, nowMs, live, t, log);
  await sweepOldRecords(db, institution, now, live, t, log);
  for (const id of institutionIds)
    await sweepUnusedGates(db, id, nowMs, live, t, log);
  return { totals: t, items: log };
}
