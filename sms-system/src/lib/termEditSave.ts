// Saving new dates for a term together with its assignments (SUBMISSION_FILES_SPEC.md S24, S25, section 7.6): read
// the term's assignments once, plan what the dates do to them (termEditPlan in assignmentDates.ts), then write the
// assignments in small batches and the term last, so a save that stops part-way leaves the old term to retry with.

import { getDocs, query, Timestamp, where, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import {
  termEditPlan,
  type TermAssignment,
  type TermAssignmentUpdate,
  type TermEditPlan,
} from "@/lib/assignmentDates";

/** The assignments with these field values, with the fields a term edit reads. One read per assignment. */
export async function loadAssignments(
  institutionId: string,
  fields: Record<string, string>,
): Promise<TermAssignment[]> {
  const filters = Object.entries(fields).map(([field, value]) => where(field, "==", value));
  const snap = await getDocs(query(institutionCollection(institutionId, "assignments"), ...filters));
  return snap.docs.map((d) => {
    const a = d.data();
    return {
      id: d.id,
      title: a.title,
      dueDate: a.dueDate,
      dueTime: a.dueTime,
      submissionsCloseOn: a.submissionsCloseOn,
      subjectId: a.subjectId,
      classId: a.classId,
    };
  });
}

/**
 * What saving these term dates (`next`, replacing the saved end date `oldEndDate`) would do to the term's assignments.
 * `subjectEnds` (a block-date edit): an assignment whose class's subject end still runs past the new end keeps it (SC7).
 */
export async function planTermEdit(
  institutionId: string,
  termId: string,
  next: { startDate: string; endDate: string },
  oldEndDate: string | undefined,
  subjectEnds: { subjectId: string; classId: string; endDate: string }[] = [],
): Promise<TermEditPlan> {
  const endOf = (a: TermAssignment) =>
    subjectEnds.find((e) => e.subjectId === a.subjectId && e.classId === a.classId && e.endDate > next.endDate)
      ?.endDate;
  return termEditPlan(await loadAssignments(institutionId, { termId }), next.startDate, next.endDate, oldEndDate, endOf);
}

/** Writes the plan's assignment updates, a few per batch, then runs `saveTerm`. */
export async function applyTermEdit(
  institutionId: string,
  plan: TermEditPlan,
  saveTerm: () => Promise<void>,
): Promise<void> {
  await writeAssignmentUpdates(institutionId, plan.batches);
  await saveTerm();
}

/** Writes assignment date updates, one batch at a time (a term edit's, or a subject end's, SC7). */
export async function writeAssignmentUpdates(
  institutionId: string,
  batches: TermAssignmentUpdate[][],
): Promise<void> {
  for (const updates of batches) {
    const batch = writeBatch(db);
    for (const u of updates) {
      batch.update(institutionDoc(institutionId, "assignments", u.id), {
        dueDate: u.dueDate,
        dueDateTimestamp: Timestamp.fromDate(u.fields.dueDateTimestamp),
        termEndAt: Timestamp.fromDate(u.fields.termEndAt),
        submissionsCloseAt: Timestamp.fromDate(u.fields.submissionsCloseAt),
        // A teacher's closing date, capped at the new end (S24); a blank one stays blank and follows the term (S25).
        ...(u.submissionsCloseOn && { submissionsCloseOn: u.submissionsCloseOn }),
      });
    }
    await batch.commit();
  }
}
