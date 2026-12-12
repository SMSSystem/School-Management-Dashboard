// Assignment date rules for scripts (SUBMISSION_FILES_SPEC.md section 4.1, S29). They repeat
// src/lib/assignmentDates.ts, because scripts can't import TypeScript; jamaicaDatesLogic.test.ts keeps the two in step.
// The demo seed uses them to write each assignment's due moment, term end and default closing time.

const DAY_MS = 86_400_000;

/** 23:59:59 in Jamaica (UTC-5) on `iso`, in milliseconds. */
export function jamaicaEndOfDayMs(iso) {
  return Date.parse(`${iso}T23:59:59-05:00`);
}

/** The default closing day: 3 days before the term ends, never before the due day (S29). */
export function defaultCloseDate(dueDate, termEndDate) {
  const fromTerm = new Date(Date.parse(`${termEndDate}T12:00:00Z`) - 3 * DAY_MS)
    .toISOString()
    .slice(0, 10);
  return fromTerm < dueDate ? dueDate : fromTerm;
}
