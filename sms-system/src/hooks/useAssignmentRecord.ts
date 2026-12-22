import { useEffect, useState } from "react";
import { getDoc, onSnapshot } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { onLoadError } from "@/lib/reportError";
import { institutionDoc, institutionSubdoc } from "@/lib/paths";
import { assignmentGradebookId, canEditAssignment, type Assignment, type Rubric } from "@/lib/assignmentDetailLogic";
import { rubricFromFrozen } from "@/lib/rubricFreeze";
import type { FrozenRubric } from "@/types/assessment";

// What the assignment detail page (scenes/(dashboard)/list/assignments/[id]) reads about the assignment itself:
// the document, its rubric, and the max score of the gradebook column it is linked to. Moved from the page as
// it was.
export function useAssignmentRecord(id: string | undefined) {
  const { institutionId, role } = useAuth();

  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [assignmentLoading, setAssignmentLoading] = useState(true);
  // Distinguishes "doesn't exist" from "exists, but firestore.rules denies
  // this reader" — onSnapshot's error callback fires for the latter (a
  // get() on one specific denied document errors, unlike a list query that
  // just returns nothing). Both render the same not-found-style message:
  // confirming *which* case it is would leak whether the document exists
  // to someone who isn't allowed to see it.
  const [denied, setDenied] = useState(false);

  const [rubric, setRubric] = useState<Rubric | null>(null);

  // gradingMode === 'gradebook' only — the linked column's own maxScore,
  // locked in the grading form rather than left freely editable (§4.3
  // mirrors performSave(), which always writes maxScore: effectiveCol.maxScore,
  // never a per-result value). Only the Grade dialogs use it, so only roles that grade read it. A student's or
  // parent's page doesn't ask: the rules (canReadStaffData) refused it on every Gradebook assignment and logged an
  // error (found by the group-work e2e spec, 2026-12-21). The spectator may read it but never grades, so a read
  // there was wasted too (SMS-131).
  const readsColumn = canEditAssignment(role);
  const [gradebookColumnMaxScore, setGradebookColumnMaxScore] = useState<number | null>(null);

  useEffect(() => {
    if (!id || !institutionId || institutionId === "*") return;
    setAssignmentLoading(true);
    setDenied(false);
    return onSnapshot(
      institutionDoc(institutionId, "assignments", id),
      (snap) => {
        setAssignmentLoading(false);
        setAssignment(snap.exists() ? ({ id: snap.id, ...snap.data() } as Assignment) : null);
      },
      () => {
        setAssignmentLoading(false);
        setDenied(true);
      },
    );
  }, [id, institutionId]);

  // Once grading started, the assignment keeps its own copy of the rubric's grid in rubric/frozen (rubricFreeze.ts):
  // that one document is read instead of the shared rubric, so the read count is the same.
  const frozen = Boolean(assignment?.rubricFrozenAt);

  useEffect(() => {
    if (!institutionId || institutionId === "*" || !assignment?.rubricId) {
      setRubric(null);
      return;
    }
    if (frozen) {
      return onSnapshot(
        institutionSubdoc(institutionId, "assignments", assignment.id, "rubric", "frozen"),
        (snap) => setRubric(snap.exists() ? rubricFromFrozen(snap.data() as FrozenRubric, institutionId) : null),
        () => setRubric(null),
      );
    }
    return onSnapshot(
      institutionDoc(institutionId, "rubrics", assignment.rubricId),
      (snap) => setRubric(snap.exists() ? ({ id: snap.id, ...snap.data() } as Rubric) : null),
      () => setRubric(null),
    );
  }, [institutionId, assignment?.id, assignment?.rubricId, frozen]);

  useEffect(() => {
    if (
      !institutionId ||
      institutionId === "*" ||
      !readsColumn ||
      assignment?.gradingMode !== "gradebook" ||
      !assignment.gradebookColumnId
    ) {
      setGradebookColumnMaxScore(null);
      return;
    }
    const gradebookId = assignmentGradebookId({ classId: assignment.classId, subjectId: assignment.subjectId, termId: assignment.termId });
    getDoc(
      institutionSubdoc(institutionId, "gradebooks", gradebookId, "columns", assignment.gradebookColumnId),
    ).then(
      (snap) => setGradebookColumnMaxScore((snap.data()?.maxScore as number | undefined) ?? null),
      onLoadError("the gradebook column", () => setGradebookColumnMaxScore(null)),
    );
  }, [institutionId, readsColumn, assignment?.gradingMode, assignment?.gradebookColumnId, assignment?.classId, assignment?.subjectId, assignment?.termId]);

  return { assignment, assignmentLoading, denied, rubric, gradebookColumnMaxScore };
}
