import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import type { AssignmentDocument } from "./firebase";
import { gradebookIdOf } from "./gradebookLogic";
import { saveGradeWithRubricAndDate } from "./grading";
import type { RubricScoring } from "./rubricScoring";
import { resultsOfAssignment } from "./submissionChecks";
import {
  addGroupGrade,
  addGroupReturn,
  addMemberResults,
  addMemberReturns,
  type GroupRef,
} from "./groupGradingBatches";
import {
  firstResultByStudent,
  resultIdsByStudent,
  batchesOf,
  GroupGradePartialError,
  memberGradesFor,
  memberResultFields,
  membersToWrite,
  type GroupGradeMode,
  type MemberGrade,
} from "./groupGradingPlan";
import type { RubricCriterion } from "@/types/assessment";

// Grading and returning a group's work (GROUP_WORK_SPEC.md section 6, PR W3a). The group's grade is saved first, in
// one batch with its tombstone (and the rubric's freeze at the first grade); then each member's result, in batches of
// 8 (groupGradingPlan.ts says why). If a later batch fails, the caller shows "Grades saved for {n} of {m} members. Try
// again." and calling again writes only what is missing. A Return marks the group returned first, then deletes the
// results this assignment wrote: the results rule lets a teacher delete a Gradebook result, which every group result
// is (GW11), so the deletes can be split. The writes are groupGradingBatches.ts's, which the rules tests run.

type SavedResult = {
  id: string;
  studentId: string;
  score?: number;
  maxScore?: number;
  groupId?: string;
  assignmentId?: string;
};

/** The members' results in the assignment's column: one query per 30 members (Firestore's `in` limit). */
async function readMemberResults(
  institutionId: string,
  columnId: string,
  memberIds: readonly string[],
): Promise<SavedResult[]> {
  const snaps = await Promise.all(
    batchesOf(memberIds, 30).map((ids) =>
      getDocs(
        query(
          collection(db, `institutions/${institutionId}/results`),
          where("gradebookColumnId", "==", columnId),
          where("studentId", "in", ids),
        ),
      ),
    ),
  );
  return snaps.flatMap((s) =>
    s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedResult, "id">) })),
  );
}

type GroupAssignment = AssignmentDocument & { id: string };

type GroupToGrade = {
  groupId: string;
  setId: string;
  memberIds: string[];
  status?: string;
  filesRemoved?: boolean;
};

type GradeGroupParams = {
  institutionId: string;
  assignment: GroupAssignment;
  group: GroupToGrade;
  /** Every member's name, for their results. */
  memberNames: Readonly<Record<string, string>>;
  mode: GroupGradeMode;
  shared: MemberGrade | null;
  individual: Readonly<Record<string, MemberGrade>>;
  graderId: string;
  graderName: string;
  rubric?: {
    title?: string;
    description?: string;
    criteria?: RubricCriterion[];
  } | null;
  rubricScoring?: RubricScoring | null;
};

/**
 * Grades a group: the group's grade, then each member's result (GW12). Shared mode copies one grade to every member;
 * individual mode needs one for each (GW9). Throws GroupGradePartialError when a members' batch fails after the
 * group's grade was saved; calling again writes only the results still missing or different.
 */
// fallow-ignore-next-line unused-export -- the group grade dialog calls it in PR W3b (GROUP_WORK_SPEC.md section 16)
export async function gradeGroupSubmission(p: GradeGroupParams): Promise<void> {
  const { institutionId, assignment, group } = p;
  const columnId = assignment.gradebookColumnId;
  if (!columnId)
    throw new Error("A group assignment needs its Gradebook column (GW11).");
  const grades = memberGradesFor(
    p.mode,
    group.memberIds,
    p.shared,
    p.individual,
  );
  const r: GroupRef = {
    institutionId,
    assignmentId: assignment.id,
    groupId: group.groupId,
  };

  const gradebookId =
    gradebookIdOf(
      assignment.classId,
      assignment.subjectId,
      assignment.termId,
    ) ?? "";
  const [columnSnap, saved] = await Promise.all([
    getDoc(
      doc(
        db,
        `institutions/${institutionId}/gradebooks/${gradebookId}/columns/${columnId}`,
      ),
    ),
    readMemberResults(institutionId, columnId, group.memberIds),
  ]);
  const columnWeight =
    (columnSnap.data()?.columnWeight as number | undefined) ?? 0;

  await saveGroupGrade(p, r);

  // Individual grades and their feedback live in memberGrades, which isn't read here, so every member is written.
  const toWrite =
    p.mode === "individual"
      ? [...group.memberIds]
      : membersToWrite(grades, saved, group.groupId);
  const existing = firstResultByStudent(saved);
  const context = {
    assignment: { ...assignment, gradebookColumnId: columnId },
    institutionId,
    columnWeight,
    group: { groupId: group.groupId, setId: group.setId },
    graderId: p.graderId,
    graderName: p.graderName,
  };
  let done = group.memberIds.length - toWrite.length;
  for (const chunk of batchesOf(toWrite)) {
    const batch = writeBatch(db);
    addMemberResults(
      batch,
      db,
      r,
      chunk.map((uid) => ({
        uid,
        existingResultId: existing.get(uid)?.id ?? null,
        fields: memberResultFields(
          context,
          { uid, name: p.memberNames[uid] ?? "" },
          grades[uid],
        ),
        ...(p.mode === "individual" ? { ownGrade: grades[uid] } : {}),
      })),
    );
    try {
      await batch.commit();
    } catch (err) {
      throw new GroupGradePartialError(done, group.memberIds.length, err);
    }
    done += chunk.length;
  }
}

/** The group's own grade batch, with the rubric's freeze and the files' date, as grading a student alone saves it. */
function saveGroupGrade(p: GradeGroupParams, r: GroupRef): Promise<void> {
  return saveGradeWithRubricAndDate({
    institutionId: r.institutionId,
    assignment: p.assignment,
    rubric: p.rubric,
    filesRemoved: p.group.filesRemoved,
    commit: (frozen, filesDeleteAt) => {
      const batch = writeBatch(db);
      addGroupGrade(batch, db, r, {
        mode: p.mode,
        shared: p.shared,
        rubricScoring: p.rubricScoring,
        graderId: p.graderId,
        graderName: p.graderName,
        frozen,
        filesDeleteAt,
      });
      return batch.commit();
    },
  });
}

/**
 * Hands a group's graded work back (S19, S36): the group marked returned, then each member's result from this
 * assignment and their own grade deleted, in batches. Calling again after a failure finishes the deletes: a group
 * already returned isn't returned twice.
 */
// fallow-ignore-next-line unused-export -- Return on the group row calls it in PR W3b (GROUP_WORK_SPEC.md section 16)
export async function returnGroupSubmission(p: {
  institutionId: string;
  assignment: Pick<AssignmentDocument, "gradebookColumnId" | "termEndAt"> & {
    id: string;
  };
  group: GroupToGrade;
  returnedBy: string;
}): Promise<void> {
  const { institutionId, assignment, group } = p;
  const r: GroupRef = {
    institutionId,
    assignmentId: assignment.id,
    groupId: group.groupId,
  };
  const saved = assignment.gradebookColumnId
    ? await readMemberResults(
        institutionId,
        assignment.gradebookColumnId,
        group.memberIds,
      )
    : [];
  if (group.status !== "returned") {
    const batch = writeBatch(db);
    addGroupReturn(batch, db, r, {
      returnedBy: p.returnedBy,
      termEndAt: assignment.termEndAt ?? null,
      filesRemoved: Boolean(group.filesRemoved),
    });
    await batch.commit();
  }
  // Every result this assignment wrote for a member, as a student's own Return deletes them: an older column may hold
  // two for one student.
  const own = resultIdsByStudent(resultsOfAssignment(saved, assignment.id));
  // Every member's own grade goes too, whatever the mode was: the group's mode is gone once it is returned, so a retry
  // can't tell, and deleting a grade that isn't there is harmless.
  let done = 0;
  for (const chunk of batchesOf(group.memberIds)) {
    const batch = writeBatch(db);
    addMemberReturns(batch, db, r, {
      resultIds: chunk.flatMap((uid) => own.get(uid) ?? []),
      memberGradeUids: chunk,
    });
    try {
      await batch.commit();
    } catch (err) {
      throw new GroupGradePartialError(
        done,
        group.memberIds.length,
        err,
        "return",
      );
    }
    done += chunk.length;
  }
}
