// Saving new dates for a term together with its assignments (SUBMISSION_FILES_SPEC.md S24, S25, section 7.6): read
// the term's assignments once, plan what the dates do to them (termEditPlan in assignmentDates.ts), then write the
// assignments in small batches and the term last, so a save that stops part-way leaves the old term to retry with.

import { getDocs, query, Timestamp, where, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { termEditPlan, type TermAssignment, type TermEditPlan } from "@/lib/assignmentDates";

/** The term's assignments, with the fields a term edit reads. One read per assignment. */
async function loadTermAssignments(institutionId: string, termId: string): Promise<TermAssignment[]> {
  const snap = await getDocs(query(institutionCollection(institutionId, "assignments"), where("termId", "==", termId)));
  return snap.docs.map((d) => {
    const a = d.data();
    return { id: d.id, title: a.title, dueDate: a.dueDate, dueTime: a.dueTime, submissionsCloseOn: a.submissionsCloseOn };
  });
}

/** What saving these term dates (`next`, replacing the saved end date `oldEndDate`) would do to the term's assignments. */
export async function planTermEdit(
  institutionId: string,
  termId: string,
  next: { startDate: string; endDate: string },
  oldEndDate: string | undefined,
): Promise<TermEditPlan> {
  return termEditPlan(await loadTermAssignments(institutionId, termId), next.startDate, next.endDate, oldEndDate);
}

/** Writes the plan's assignment updates, a few per batch, then runs `saveTerm`. */
export async function applyTermEdit(
  institutionId: string,
  plan: TermEditPlan,
  saveTerm: () => Promise<void>,
): Promise<void> {
  for (const updates of plan.batches) {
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
  await saveTerm();
}
