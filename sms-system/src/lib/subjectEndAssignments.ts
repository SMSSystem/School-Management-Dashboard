import {
  subjectEndAssignmentPlan,
  type SubjectEndAssignmentPlan,
  type TermAssignment,
} from "@/lib/assignmentDates";
import { shortDate } from "@/lib/blockDates";
import { reportError } from "@/lib/reportError";
import type { SessionPlan, SubjectEnd } from "@/lib/sessions";
import { loadAssignments, writeAssignmentUpdates } from "@/lib/termEditSave";

// SC7 (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 5.2): a class's assignments of a subject end at its
// subject end, so a session save that moves that end moves theirs. The saver's own assignments, or all of them for an
// admin (the read rules let a teacher see only their own); a co-teacher's keeps its old end until it is saved again,
// when the form takes the subject end. Planned before the session transaction (it may refuse), written right after it
// in small batches (an assignment write's rules may read its gradebook column, which a several-session transaction has
// no room for).

export type AssignmentEndInput = {
  institutionId: string;
  subject: { id: string };
  classId: string;
  termId: string;
  calendar: { termEnd: string };
  uid: string;
  /** The saver may read every assignment of the class (an admin), not only their own. */
  allAssignments?: boolean;
};

/** Why a session save would move a subject end back past assignments (5.2), naming them: "… on 18 Dec 2026, …". */
export function subjectEndRefusal(
  blocked: TermAssignment[],
  newEndDate: string,
): string {
  const end = shortDate(newEndDate);
  const names = blocked
    .map(
      (a) =>
        `"${a.title || "Untitled"}" (due ${a.dueDate ? shortDate(a.dueDate) : "no date"})`,
    )
    .join(", ");
  return `This would end the subject's sessions on ${end}, before ${names}. Move ${blocked.length === 1 ? "that assignment" : "those assignments"} to ${end} or earlier first.`;
}

/** The end a plan leaves: its new subject end, the term's when it deletes one, else the one before. */
function endAfter(
  plan: SessionPlan,
  before: SubjectEnd | undefined,
  termEnd: string,
): string {
  if (plan.end?.op === "set") return plan.end.endDate;
  if (plan.end?.op === "delete") return termEnd;
  return before?.endDate ?? termEnd;
}

/**
 * What the save does to the class's assignments: null when the end stays. Throws the refusal (as `refuse` builds it)
 * when the end would move back past one of them.
 */
export async function planAssignmentEnds(
  input: AssignmentEndInput,
  plan: SessionPlan,
  before: SubjectEnd | undefined,
  refuse: (message: string) => Error,
): Promise<SubjectEndAssignmentPlan | null> {
  const termEnd = input.calendar.termEnd;
  const newEnd = endAfter(plan, before, termEnd);
  if (newEnd === (before?.endDate ?? termEnd)) return null;
  const assignments = await loadAssignments(input.institutionId, {
    subjectId: input.subject.id,
    classId: input.classId,
    termId: input.termId,
    ...(input.allAssignments ? {} : { teacherId: input.uid }),
  });
  const moved = subjectEndAssignmentPlan(assignments, newEnd);
  if (moved.blocked.length > 0)
    throw refuse(subjectEndRefusal(moved.blocked, newEnd));
  return moved;
}

/** Writes the assignments' new end; the notice to show when that fails (the sessions are already saved). */
export async function moveAssignmentEnds(
  institutionId: string,
  moved: SubjectEndAssignmentPlan | null,
): Promise<string | null> {
  const count = moved?.batches.flat().length ?? 0;
  if (!moved || count === 0) return null;
  try {
    await writeAssignmentUpdates(institutionId, moved.batches);
    return null;
  } catch (err) {
    reportError(err, { what: "assignment ends", quiet: true });
    return `The sessions are saved, but ${count === 1 ? "an assignment" : "some of this class's assignments"} may still end on the old date. Open ${count === 1 ? "it" : "each one"} and save to move ${count === 1 ? "it" : "them"}.`;
  }
}
