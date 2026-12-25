// An assignment's dates and its term's: the due moment in Jamaica time, the term's end, the closing time, the
// term-date check, and what a term edit does to the term's assignments (SUBMISSION_FILES_SPEC.md S13, S20, S21, S23,
// S24, S25, S29, S37 and section 7). Pure: no Firebase, so the form and the term editors share it. Scripts can't
// import TypeScript, so scripts/jamaicaDatesLogic.mjs keeps a copy for the demo seed, and jamaicaDatesLogic.test.ts
// keeps the two equal.
// Instants are Dates; callers turn them into Timestamps.

import { addDaysIso, isIsoDateString, jamaicaDateTime, jamaicaEndOfDay } from "./isoDate";

/** A blank closing date means 3 days before the term ends, never before the due day (S29). */
const CLOSE_DAYS_BEFORE_TERM_END = 3;

/**
 * Assignments a term edit writes per batch. Each update runs the full assignment rule (the user, and the gradebook
 * column in gradebook mode), and a batch may make 20 rule calls in all (section 7.6).
 */
export const ASSIGNMENTS_PER_BATCH = 3;

/** Why a term's dates are not valid, or null (S13): both real "YYYY-MM-DD" dates, the end after the start. */
export function validateTermDates(startDate: unknown, endDate: unknown): string | null {
  if (!isIsoDateString(startDate)) return "Start date is required.";
  if (!isIsoDateString(endDate)) return "End date is required.";
  if (endDate <= startDate) return "End date must be after the start date.";
  return null;
}

/** A due time: "HH:MM" on a quarter hour (S21). An empty or absent one means the end of the day. */
export function isDueTime(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):(00|15|30|45)$/.test(value);
}

/** "15:30" as "3:30 pm". */
export function formatDueTime(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** The due-time choices: the end of the day first, then every quarter hour from 00:00 to 23:45. */
export function dueTimeOptions(): { value: string; label: string }[] {
  const times = Array.from({ length: 96 }, (_, i) => {
    const value = `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`;
    return { value, label: formatDueTime(value) };
  });
  return [{ value: "", label: "End of day (11:59 pm)" }, ...times];
}

/** The due moment: the due time on the due day in Jamaica, or 23:59:59 when there is none (S21). */
export function dueMoment(dueDate: string, dueTime?: string | null): Date {
  return isDueTime(dueTime) ? jamaicaDateTime(dueDate, dueTime) : jamaicaEndOfDay(dueDate);
}

/** The term's end as an instant: 23:59:59 in Jamaica on its end date. */
export function termEndMoment(termEndDate: string): Date {
  return jamaicaEndOfDay(termEndDate);
}

/** The default closing day (S29): 3 days before the term ends, but never before the due day. */
export function defaultCloseDate(dueDate: string, termEndDate: string): string {
  const fromTerm = addDaysIso(termEndDate, -CLOSE_DAYS_BEFORE_TERM_END);
  return fromTerm < dueDate ? dueDate : fromTerm;
}

/** The closing day: the teacher's own (S23) when set, else the default (S29). */
export function closeDate(dueDate: string, termEndDate: string, closeOn?: string | null): string {
  return isIsoDateString(closeOn) ? closeOn : defaultCloseDate(dueDate, termEndDate);
}

/** Why a teacher's closing date can't be used, or null (S23): it must fall from the due day to the term's last day. */
export function closeDateProblem(dueDate: string, closeOn: string | null | undefined, termEndDate: unknown): string | null {
  if (!closeOn) return null;
  if (!isIsoDateString(closeOn)) return "Enter a valid closing date.";
  if (closeOn < dueDate) return "Submissions can't close before the due date.";
  if (isIsoDateString(termEndDate) && closeOn > termEndDate)
    return "Submissions must close by the term's last day.";
  return null;
}

/** S37: a teacher's closing date later than the default, so work handed in late may be removed before it is graded. */
export function lateCloseWarning(dueDate: string, closeOn: string | null | undefined, termEndDate: unknown): boolean {
  return isIsoDateString(closeOn) && isIsoDateString(termEndDate) && closeOn > defaultCloseDate(dueDate, termEndDate);
}

/** The date fields an assignment stores for its due date and its term (section 4.1). */
export type AssignmentDateFields = {
  dueDateTimestamp: Date;
  termEndAt: Date;
  submissionsCloseAt: Date;
};

/**
 * The stored date fields for a due date inside its term, closing on the teacher's date (S23) or the default (S29).
 * Null when the term's end is not a valid date, the due date falls after it, or the closing date is out of bounds:
 * the rules require these fields (PR B2), so the save is refused before it is sent.
 */
export function assignmentDateFields(
  dueDate: string,
  dueTime: string | null | undefined,
  termEndDate: unknown,
  closeOn?: string | null,
): AssignmentDateFields | null {
  if (!isIsoDateString(dueDate) || !isIsoDateString(termEndDate) || dueDate > termEndDate) return null;
  if (closeDateProblem(dueDate, closeOn, termEndDate)) return null;
  return {
    dueDateTimestamp: dueMoment(dueDate, dueTime),
    termEndAt: termEndMoment(termEndDate),
    submissionsCloseAt: jamaicaEndOfDay(closeDate(dueDate, termEndDate, closeOn)),
  };
}

/** Why a due date can't be used with this term, or null (S20). */
export function dueDateProblem(
  dueDate: string,
  term: { startDate?: unknown; endDate?: unknown } | undefined,
): string | null {
  if (!term || !isIsoDateString(term.startDate) || !isIsoDateString(term.endDate)) return null;
  if (dueDate < term.startDate || dueDate > term.endDate)
    return "The due date must be within the term.";
  return null;
}

/**
 * The date picker's limits (S20): the term's first and last days. None when editing an assignment whose stored due
 * date is already outside the term (saved before PR B1), because the browser would then refuse to save the form at
 * all; a changed date is still checked on Save (dueChoiceProblem).
 */
export function dueDateLimits(
  term: { startDate?: unknown; endDate?: unknown } | undefined,
  storedDueDate?: unknown,
): { min?: string; max?: string } {
  if (!term || !isIsoDateString(term.startDate) || !isIsoDateString(term.endDate)) return {};
  if (isIsoDateString(storedDueDate) && dueDateProblem(storedDueDate, term)) return {};
  return { min: term.startDate, max: term.endDate };
}

/** Whole days from `today` to `dueDate` (negative once it has passed), both "YYYY-MM-DD". */
export function daysUntilIso(dueDate: string, today: string): number {
  return Math.round((Date.parse(`${dueDate}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
}

/** The terms the assignment form offers (S20): those not yet finished, plus the assignment's own term when editing. */
export function pickableTerms<T extends { id: string; endDate?: unknown }>(
  terms: readonly T[],
  today: string,
  keepTermId?: string,
): T[] {
  return terms.filter(
    (t) => t.id === keepTermId || !isIsoDateString(t.endDate) || t.endDate >= today,
  );
}

/**
 * Why the due date or time chosen can't be saved, or null: the due date must lie inside the term (S20), and once the
 * term has ended an existing assignment's due date and time can no longer change (section 7.3).
 */
export function dueChoiceProblem(
  choice: { dueDate: string; dueTime?: string; closeOn?: string },
  term: { startDate?: unknown; endDate?: unknown } | undefined,
  today: string,
  original?: { dueDate?: unknown; dueTime?: unknown; closeOn?: unknown },
): string | null {
  const same = (a: unknown, b: unknown) => ((a as string | undefined) || "") === ((b as string | undefined) || "");
  const changed =
    !original ||
    choice.dueDate !== original.dueDate ||
    !same(choice.dueTime, original.dueTime) ||
    !same(choice.closeOn, original.closeOn);
  if (!changed) return null;
  if (original && term && isIsoDateString(term.endDate) && term.endDate < today)
    return "This term has ended, so the due and closing dates can no longer change.";
  return dueDateProblem(choice.dueDate, term) ?? closeDateProblem(choice.dueDate, choice.closeOn, term?.endDate);
}

/** The assignment fields a term edit reads. */
export type TermAssignment = {
  id: string;
  title?: string;
  dueDate?: string;
  dueTime?: string;
  /** The teacher's closing date (S23), when one was set. */
  submissionsCloseOn?: string;
  /** For a block-date edit: which subject end (SC7) the assignment may follow. */
  subjectId?: string;
  classId?: string;
};

/** One assignment a term edit changes. */
export type TermAssignmentUpdate = {
  id: string;
  dueDate: string;
  dueTime?: string;
  /** The teacher's closing date after the edit, when one was set (capped at the new end, S24). */
  submissionsCloseOn?: string;
  fields: AssignmentDateFields;
};

/** What saving new term dates does to the term's assignments (S24, S25). */
export type TermEditPlan = {
  /** Assignments due after the new end date: they move to it. */
  movedToEnd: TermAssignment[];
  /** Assignments due before the new start date: they keep their dates. */
  beforeStart: TermAssignment[];
  /** Assignments not due after the new end, whose teacher-set closing date is after it: it moves to the end (S24). */
  closeMovedToEnd: TermAssignment[];
  /** Every assignment the save rewrites, in batches of ASSIGNMENTS_PER_BATCH: all of them when the end date changes, else only the moved ones. */
  batches: TermAssignmentUpdate[][];
};

/**
 * The plan for a term whose dates change: an assignment due after the new end moves to the end date, keeping its due
 * time, and a closing date the teacher set after the new end moves to it (S24). When the end date changes (or
 * `oldEndDate` is unknown), every assignment with a valid due date gets the new term end and its closing time again
 * (S25: a blank closing date follows the term, a teacher's stays); otherwise only the moved ones are written, so a
 * start-date change costs no writes. An assignment due before the new start keeps its dates and is only listed.
 * `endOf` gives an assignment's own end when its class's subject end still runs past the new end (SC7): it keeps that.
 */
export function termEditPlan(
  assignments: TermAssignment[],
  newStartDate: string,
  newEndDate: string,
  oldEndDate?: string,
  endOf?: (a: TermAssignment) => string | undefined,
): TermEditPlan {
  const endChanged = oldEndDate !== newEndDate;
  const movedToEnd: TermAssignment[] = [];
  const beforeStart: TermAssignment[] = [];
  const closeMovedToEnd: TermAssignment[] = [];
  const updates: TermAssignmentUpdate[] = [];
  for (const a of assignments) {
    if (!isIsoDateString(a.dueDate)) continue;
    const end = endOf?.(a) ?? newEndDate;
    let dueDate = a.dueDate;
    const moves = dueDate > end;
    if (moves) {
      movedToEnd.push(a);
      dueDate = end;
    } else if (dueDate < newStartDate) {
      beforeStart.push(a);
    }
    let closeOn = isIsoDateString(a.submissionsCloseOn) ? a.submissionsCloseOn : undefined;
    if (closeOn && closeOn > end) {
      if (!moves) closeMovedToEnd.push(a);
      closeOn = end;
    }
    if (!moves && !endChanged) continue;
    const update = assignmentUpdate(a, dueDate, end, closeOn);
    if (update) updates.push(update);
  }
  return { movedToEnd, beforeStart, closeMovedToEnd, batches: inBatches(updates) };
}

/** An assignment's new dates and stored fields with this end, or null when its dates don't parse. */
function assignmentUpdate(
  a: TermAssignment,
  dueDate: string,
  end: string,
  closeOn: string | undefined,
): TermAssignmentUpdate | null {
  const fields = assignmentDateFields(dueDate, a.dueTime, end, closeOn);
  if (!fields) return null;
  return {
    id: a.id,
    dueDate,
    ...(isDueTime(a.dueTime) && { dueTime: a.dueTime }),
    ...(closeOn && { submissionsCloseOn: closeOn }),
    fields,
  };
}

/** Updates ASSIGNMENTS_PER_BATCH to a batch. */
function inBatches(updates: TermAssignmentUpdate[]): TermAssignmentUpdate[][] {
  const batches: TermAssignmentUpdate[][] = [];
  for (let i = 0; i < updates.length; i += ASSIGNMENTS_PER_BATCH)
    batches.push(updates.slice(i, i + ASSIGNMENTS_PER_BATCH));
  return batches;
}

/** The lines an admin confirms before the save (S24): what moves to the new end, and what now falls before the start. */
export function termEditNotice(plan: TermEditPlan, endDate: string): string[] {
  const name = (a: TermAssignment) => `"${a.title || "Untitled"}" (due ${a.dueDate})`;
  return [
    ...plan.movedToEnd.map((a) => `${name(a)} will be due on ${endDate} instead.`),
    ...plan.closeMovedToEnd.map((a) => `${name(a)} will close to submissions on ${endDate} instead of ${a.submissionsCloseOn}.`),
    ...plan.beforeStart.map((a) => `${name(a)} will be due before the term starts. Its date stays as it is.`),
  ];
}

/** What a class's subject end moving to `newEndDate` does to its assignments of that subject (SC7, 5.2). */
export type SubjectEndAssignmentPlan = {
  /** Due or closing after a smaller new end: the session save is refused until they are moved. */
  blocked: TermAssignment[];
  /** Every other assignment, with the new end and its closing time again, ASSIGNMENTS_PER_BATCH to a batch. */
  batches: TermAssignmentUpdate[][];
};

/**
 * The plan for the class's assignments of a subject when its subject end (the end of its sessions, past a custom
 * block's end or back on it) moves: nothing may be left due or closing after the new end (5.2: the end never moves
 * back past an assignment), and the rest take the new end, as a term edit does (S25: a blank closing date follows it).
 */
export function subjectEndAssignmentPlan(
  assignments: TermAssignment[],
  newEndDate: string,
): SubjectEndAssignmentPlan {
  const blocked: TermAssignment[] = [];
  const updates: TermAssignmentUpdate[] = [];
  for (const a of assignments) {
    if (!isIsoDateString(a.dueDate)) continue;
    const closeOn = isIsoDateString(a.submissionsCloseOn) ? a.submissionsCloseOn : undefined;
    if (a.dueDate > newEndDate || (closeOn && closeOn > newEndDate)) {
      blocked.push(a);
      continue;
    }
    const update = assignmentUpdate(a, a.dueDate, newEndDate, closeOn);
    if (update) updates.push(update);
  }
  return { blocked, batches: inBatches(updates) };
}

/** Why a session save would move a subject end back past assignments (5.2), naming them. */
export function subjectEndRefusal(blocked: TermAssignment[], newEndDate: string): string {
  const names = blocked.map((a) => `"${a.title || "Untitled"}" (due ${a.dueDate})`).join(", ");
  return `This would end the subject's sessions on ${newEndDate}, before ${names}. Move ${blocked.length === 1 ? "that assignment" : "those assignments"} to ${newEndDate} or earlier first.`;
}
