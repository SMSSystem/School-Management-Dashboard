import { db } from "@/lib/firebase";
import { sessionDocsWhere } from "@/lib/sessionChangesData";
import { invalidateSessionChanges } from "@/lib/sessionChangesQuery";
import {
  moveAssignmentEnds,
  planAssignmentEnds,
} from "@/lib/subjectEndAssignments";
import {
  planSessionSave,
  subjectEndId,
  type SessionPlan,
} from "@/lib/sessions";
import {
  SessionSaveError,
  runSessionPlan,
  type SaveSessionInput,
} from "@/lib/sessionChangeTransaction";

// Saving session changes (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 5.4): the subject and class's
// changes are read just before (a transaction can't query), planned (lib/sessions/plan.ts), and run in one transaction
// (lib/sessionChangeTransaction.ts). Online only (SC9). When the plan moves the class's subject end, its assignments
// follow, checked before and written right after (lib/subjectEndAssignments.ts, SC7).

export {
  SESSION_RACE_MESSAGE,
  SessionSaveError,
  type SaveSessionInput,
} from "@/lib/sessionChangeTransaction";

/**
 * Saves one dialog's changes. Throws SessionSaveError with the message to show when it is refused. `assignmentNote`
 * says what to do when the assignments' new end couldn't be written.
 */
export async function saveSessionChanges(
  input: SaveSessionInput,
): Promise<SessionPlan & { assignmentNote: string | null }> {
  const fresh = await sessionDocsWhere(
    input.institutionId,
    "subjectId",
    input.subject.id,
  );
  const mine = <T extends { classId: string; termId: string }>(d: T) =>
    d.classId === input.classId && d.termId === input.termId;
  const plan = planSessionSave({
    ...input,
    changes: fresh.changes.filter(mine),
    ends: fresh.ends.filter(mine),
  });
  if ("error" in plan) throw new SessionSaveError(plan.error);
  const endId = subjectEndId(input.subject.id, input.classId, input.termId);
  const before = fresh.ends.find((e) => e.id === endId);
  const moved = await planAssignmentEnds(
    input,
    plan,
    before,
    (message) => new SessionSaveError(message),
  );
  await runSessionPlan(db, input, plan, before);
  await invalidateSessionChanges(input.institutionId);
  const assignmentNote = await moveAssignmentEnds(input.institutionId, moved);
  return { ...plan, assignmentNote };
}
