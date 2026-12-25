import { getDoc, getDocs, query, where } from "firebase/firestore";
import {
  termEditPlan,
  termEndMoment,
  type TermAssignment,
} from "@/lib/assignmentDates";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { writeAssignmentUpdates } from "@/lib/termEditSave";

// SC29 with SC7 (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, sections 5.2 and 7): a class moved to another term
// loses its old term's subject ends, so its old-term assignments that ended at one (past the block's end) go back on
// the old term's end, due and closing dates capped there, as a term edit does. Found by their stored end, not by the
// subject-end docs, so a second save still finishes the job after those docs are gone. Admins only (the Class form).
// Deleting a leftover for a class taken off its subject (the block's Session changes list) resets only that subject's
// assignments of the class, as its subject end goes with the leftover.

/**
 * Puts the class's old-term assignments that end after the term's end back on it, only `subjectId`'s when given. One
 * term read, one query (filtered here, so no new index).
 */
export async function resetRunPastAssignments(
  institutionId: string,
  classId: string,
  termId: string,
  subjectId?: string,
): Promise<void> {
  const term = (
    await getDoc(institutionDoc(institutionId, "terms", termId))
  ).data();
  const startDate = term?.startDate as string | undefined;
  const endDate = term?.endDate as string | undefined;
  if (!startDate || !endDate) return;
  const termEnd = termEndMoment(endDate).getTime();
  const snap = await getDocs(
    query(
      institutionCollection(institutionId, "assignments"),
      where("classId", "==", classId),
      where("termId", "==", termId),
    ),
  );
  const runPast: TermAssignment[] = snap.docs
    .filter((d) => {
      if (subjectId && d.data().subjectId !== subjectId) return false;
      const end = d.data().termEndAt as { toMillis?: () => number } | undefined;
      return typeof end?.toMillis === "function" && end.toMillis() > termEnd;
    })
    .map((d) => {
      const a = d.data();
      return {
        id: d.id,
        title: a.title,
        dueDate: a.dueDate,
        dueTime: a.dueTime,
        submissionsCloseOn: a.submissionsCloseOn,
      };
    });
  if (runPast.length === 0) return;
  await writeAssignmentUpdates(
    institutionId,
    termEditPlan(runPast, startDate, endDate).batches,
  );
}
