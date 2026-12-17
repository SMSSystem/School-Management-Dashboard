import {
  deleteField,
  doc,
  serverTimestamp,
  type Firestore,
  type Timestamp,
  type WriteBatch,
} from "firebase/firestore";
import { feedbackAndRubricFields } from "./gradeFields";
import { upsertResult } from "./resultUpsert";
import type { RubricScoring } from "./rubricScoring";
import { GRADE_FIELDS } from "./submissionChecks";
import {
  submissionPath,
  tombstonePath,
} from "./submissionUpload/uploadBatches";
import type { GroupGradeMode, MemberGrade } from "./groupGradingPlan";
import type { FrozenRubric } from "@/types/assessment";

// The writes of grading and returning a group's work (GROUP_WORK_SPEC.md section 6, PR W3a), one builder per batch.
// They take the database and import no app one, so the rules tests (rules-tests/groupGrading.rules.test.ts) commit
// exactly what the page does; groupGrading.ts reads what they need and runs them in order.

export type GroupRef = {
  institutionId: string;
  assignmentId: string;
  groupId: string;
};

const groupPath = (r: GroupRef) => submissionPath({ ...r, studentId: "" });
const memberGradePath = (r: GroupRef, uid: string) =>
  `${groupPath(r)}/memberGrades/${uid}`;

/** The group submission's grade and its tombstone, with the rubric's freeze when this is the first grade. */
export function addGroupGrade(
  batch: WriteBatch,
  fs: Firestore,
  r: GroupRef,
  g: {
    mode: GroupGradeMode;
    shared: MemberGrade | null;
    rubricScoring?: RubricScoring | null;
    graderId: string;
    graderName: string;
    filesDeleteAt: Timestamp | null;
    frozen?: Omit<FrozenRubric, "frozenAt"> | null;
  },
): void {
  const shared = g.mode === "shared" && g.shared;
  batch.update(doc(fs, groupPath(r)), {
    ...(shared
      ? {
          grade: g.shared!.score,
          maxGrade: g.shared!.maxScore,
          ...feedbackAndRubricFields(g.shared!.feedback, g.rubricScoring),
        }
      : {
          grade: deleteField(),
          maxGrade: deleteField(),
          ...feedbackAndRubricFields(undefined, g.rubricScoring),
        }),
    gradeMode: g.mode,
    gradedBy: g.graderId,
    gradedByName: g.graderName,
    gradedAt: serverTimestamp(),
    status: "graded",
    ...(g.filesDeleteAt && { filesDeleteAt: g.filesDeleteAt }),
  });
  batch.update(doc(fs, tombstonePath({ ...r, studentId: "" })), {
    wasGraded: true,
  });
  if (g.frozen) {
    const assignment = `institutions/${r.institutionId}/assignments/${r.assignmentId}`;
    batch.set(doc(fs, `${assignment}/rubric/frozen`), {
      ...g.frozen,
      frozenAt: serverTimestamp(),
    });
    batch.update(doc(fs, assignment), {
      rubricFrozenAt: serverTimestamp(),
      rubricFrozenTitle: g.frozen.title,
    });
  }
}

/** One batch of members' results, with their own grades in individual mode (memberGrades, read only by them). */
export function addMemberResults(
  batch: WriteBatch,
  fs: Firestore,
  r: GroupRef,
  members: readonly {
    uid: string;
    existingResultId: string | null;
    fields: Record<string, unknown>;
    ownGrade?: MemberGrade;
  }[],
): void {
  for (const m of members) {
    upsertResult(batch, fs, r.institutionId, m.existingResultId, m.fields);
    if (m.ownGrade)
      batch.set(doc(fs, memberGradePath(r, m.uid)), {
        grade: m.ownGrade.score,
        maxGrade: m.ownGrade.maxScore,
        ...(m.ownGrade.feedback ? { feedback: m.ownGrade.feedback } : {}),
      });
  }
}

/** The group handed back: no grade left, its files kept until the term ends again (S9). */
export function addGroupReturn(
  batch: WriteBatch,
  fs: Firestore,
  r: GroupRef,
  p: { returnedBy: string; termEndAt: Timestamp | null; filesRemoved: boolean },
): void {
  batch.update(doc(fs, groupPath(r)), {
    ...Object.fromEntries(GRADE_FIELDS.map((key) => [key, deleteField()])),
    gradeMode: deleteField(),
    status: "returned",
    returnedAt: serverTimestamp(),
    returnedBy: p.returnedBy,
    ...(p.termEndAt && !p.filesRemoved && { filesDeleteAt: p.termEndAt }),
  });
}

/** One batch of a Return's deletes: members' results and their own grades. */
export function addMemberReturns(
  batch: WriteBatch,
  fs: Firestore,
  r: GroupRef,
  p: { resultIds: readonly string[]; memberGradeUids: readonly string[] },
): void {
  for (const id of p.resultIds)
    batch.delete(doc(fs, `institutions/${r.institutionId}/results/${id}`));
  for (const uid of p.memberGradeUids)
    batch.delete(doc(fs, memberGradePath(r, uid)));
}
