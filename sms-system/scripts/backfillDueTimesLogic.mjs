// The pure part of backfill-assignment-due-times.mjs (SUBMISSION_FILES_SPEC.md S22, section 7.7): its flags, and
// what one assignment needs. Kept apart from the Firestore calls so the tests can run it. The date rules repeat
// src/lib/assignmentDates.ts (scripts can't import TypeScript); backfillDueTimes.test.ts keeps the two in step.

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** True for a real "YYYY-MM-DD" date. */
export function isIsoDate(value) {
  if (typeof value !== "string" || !ISO.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** 23:59:59 in Jamaica (UTC-5) on `iso`, in milliseconds. */
export function jamaicaEndOfDayMs(iso) {
  return Date.parse(`${iso}T23:59:59-05:00`);
}

/** The default closing day: 3 days before the term ends, never before the due day (S29). */
export function defaultCloseDate(dueDate, termEndDate) {
  const fromTerm = new Date(Date.parse(`${termEndDate}T12:00:00Z`) - 3 * DAY_MS).toISOString().slice(0, 10);
  return fromTerm < dueDate ? dueDate : fromTerm;
}

/**
 * The due moments written before PR B1: midnight UTC on the due day (the assignment form), and 04:59:00 UTC on the due
 * day (the demo seed, 11:59 pm the night before in Jamaica).
 */
export function isOldDueMoment(dueDate, dueMs) {
  return dueMs === Date.parse(`${dueDate}T00:00:00Z`) || dueMs === Date.parse(`${dueDate}T04:59:00Z`);
}

/** The script's flags, as { opts }, { help: true } or { error }. Never exits, so it can be tested. */
export function parseBackfillArgs(argv) {
  const opts = { keyPath: null, institution: null, live: false };
  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") return { help: true };
    if (arg === "--live") opts.live = true;
    else if (arg.startsWith("--key=")) opts.keyPath = arg.slice("--key=".length);
    else if (arg.startsWith("--institution=")) opts.institution = arg.slice("--institution=".length);
    else return { error: `Unrecognized argument: ${arg}` };
  }
  if (opts.institution !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(opts.institution))
    return { error: "--institution must be a single institution id (no slashes, dots or spaces)." };
  return { opts };
}

/**
 * What one assignment needs, from its stored values (times in ms, or null when absent):
 *  - `update`: the fields to write, in ms (dueDateTimestamp, termEndAt, submissionsCloseAt), or null when none;
 *  - `notes`: what the owner should look at: "due-not-midnight" (a due moment that is none of the old values, nor
 *    already the new one, so it is left as it is), "no-due-date", "no-term-end" (its term is missing or has no
 *    valid end date) and "due-after-term" (due after its term ends). The last two get no term fields.
 * Running it twice changes nothing the second time.
 */
export function planAssignment({ dueDate, dueTime, dueMs, termEndAtMs, closeAtMs, termEndDate }) {
  const update = {};
  const notes = [];
  if (!isIsoDate(dueDate)) return { update: null, notes: ["no-due-date"] };
  const target = dueTime ? Date.parse(`${dueDate}T${dueTime}:00-05:00`) : jamaicaEndOfDayMs(dueDate);
  let newDue = dueMs;
  if (isOldDueMoment(dueDate, dueMs)) newDue = target;
  else if (dueMs !== target) notes.push("due-not-midnight");
  if (newDue !== dueMs) update.dueDateTimestamp = newDue;

  if (!isIsoDate(termEndDate)) notes.push("no-term-end");
  else if (dueDate > termEndDate) notes.push("due-after-term");
  else if (newDue === target) {
    const termEnd = jamaicaEndOfDayMs(termEndDate);
    const close = jamaicaEndOfDayMs(defaultCloseDate(dueDate, termEndDate));
    if (termEndAtMs !== termEnd) update.termEndAt = termEnd;
    if (closeAtMs !== close) update.submissionsCloseAt = close;
  }
  return { update: Object.keys(update).length > 0 ? update : null, notes };
}

/** Totals for the run's summary. */
export function totalPlans(plans) {
  const t = { assignments: plans.length, updated: 0, dueMoved: 0, notes: {} };
  for (const p of plans) {
    if (p.update) t.updated += 1;
    if (p.update?.dueDateTimestamp !== undefined) t.dueMoved += 1;
    for (const n of p.notes) t.notes[n] = (t.notes[n] ?? 0) + 1;
  }
  return t;
}
