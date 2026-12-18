// Grading a group's work (GROUP_WORK_SPEC.md section 6, GW9, GW10 and GW12, PR W3a), with no database. A group is
// graded shared (one grade for every member) or individual (a grade each, all of them needed). The rubric is scored
// once and copied to every member (GW10). Each member gets exactly one result in the assignment's Gradebook column
// (GW12): report cards count duplicates twice. The results go in batches of 8 members, because each result write runs
// the results rule, which reads the subject, and Firestore allows 20 such reads in one batch.

export type GroupGradeMode = "shared" | "individual";

export type MemberGrade = {
  score: number;
  maxScore: number;
  feedback?: string;
};

/** Members per results batch (GW24's default): within the rule-call limit with the rules' own reads. */
export const RESULT_BATCH_SIZE = 8;

export class GroupGradeIncompleteError extends Error {
  constructor(public readonly missing: readonly string[]) {
    super("Give every member a grade before saving.");
    this.name = "GroupGradeIncompleteError";
  }
}

/**
 * Each member's grade: the shared grade copied to all (shared mode), or each member's own (individual mode, where a
 * missing member refuses the save, GW9). Feedback in shared mode stays on the group submission.
 */
export function memberGradesFor(
  mode: GroupGradeMode,
  memberIds: readonly string[],
  shared: MemberGrade | null,
  individual: Readonly<Record<string, MemberGrade>>,
): Record<string, MemberGrade> {
  if (mode === "shared") {
    if (!shared) throw new GroupGradeIncompleteError(memberIds);
    return Object.fromEntries(
      memberIds.map((uid) => [
        uid,
        { score: shared.score, maxScore: shared.maxScore },
      ]),
    );
  }
  const missing = memberIds.filter((uid) => !individual[uid]);
  if (missing.length > 0) throw new GroupGradeIncompleteError(missing);
  return Object.fromEntries(memberIds.map((uid) => [uid, individual[uid]]));
}

/** Individual grades start as copies of the shared grade (GW9), keeping any the teacher has already given. */
export function startingIndividualGrades(
  memberIds: readonly string[],
  shared: MemberGrade | null,
  existing: Readonly<Record<string, MemberGrade>>,
): Record<string, MemberGrade> {
  const out: Record<string, MemberGrade> = {};
  for (const uid of memberIds) {
    const own = existing[uid] ?? (shared ? { ...shared } : null);
    if (own) out[uid] = own;
  }
  return out;
}

export function batchesOf<T>(
  items: readonly T[],
  size = RESULT_BATCH_SIZE,
): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

/** What a member's result says about where it came from, beside the usual result fields (spec section 4.5). */
export type GroupResultContext = {
  assignment: {
    id: string;
    title?: string;
    subjectName?: string;
    classId: string;
    className?: string;
    termId: string;
    subjectId: string;
    departmentId?: string;
    gradebookColumnId: string;
  };
  institutionId: string;
  columnWeight: number;
  group: { groupId: string; setId: string };
  graderId: string;
  graderName: string;
};

/** One member's `results` fields, as grading a student alone writes them in Gradebook mode, plus the group's ids. */
export function memberResultFields(
  c: GroupResultContext,
  member: { uid: string; name: string },
  grade: MemberGrade,
): Record<string, unknown> {
  const a = c.assignment;
  return {
    studentId: member.uid,
    studentName: member.name,
    classId: a.classId,
    className: a.className ?? "",
    termId: a.termId,
    institutionId: c.institutionId,
    subjectId: a.subjectId,
    assessmentName: a.title ?? a.subjectName ?? "",
    assessmentType: "coursework",
    score: grade.score,
    maxScore: grade.maxScore,
    teacherId: c.graderId,
    teacherName: c.graderName,
    departmentId: a.departmentId ?? "",
    assignmentId: a.id,
    weight: c.columnWeight,
    columnWeight: c.columnWeight,
    gradebookColumnId: a.gradebookColumnId,
    source: "gradebook",
    groupId: c.group.groupId,
    groupSetId: c.group.setId,
    groupSubmissionId: c.group.groupId,
  };
}

type SavedResult = {
  id: string;
  studentId: string;
  score?: number;
  maxScore?: number;
  groupId?: string;
};

/**
 * The members whose result still needs writing: missing, a different grade, or not yet marked as this group's. On a
 * retry after a later batch failed, only these are written ("Grades saved for {n} of {m} members. Try again.").
 */
/**
 * Each member's result in the column: the first found, as the Gradebook (`findColumnResult`) and a student's grade
 * (`grading.ts`) take it, so a column holding two for one student (older data) has the one the Gradebook shows
 * updated, never the other.
 */
export function firstResultByStudent<T extends { studentId: string }>(
  saved: readonly T[],
): Map<string, T> {
  const out = new Map<string, T>();
  for (const r of saved) if (!out.has(r.studentId)) out.set(r.studentId, r);
  return out;
}

/** Every result's id, by student: a Return deletes them all. */
export function resultIdsByStudent(
  saved: readonly { id: string; studentId: string }[],
): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const r of saved)
    out.set(r.studentId, [...(out.get(r.studentId) ?? []), r.id]);
  return out;
}

export function membersToWrite(
  grades: Readonly<Record<string, MemberGrade>>,
  saved: readonly SavedResult[],
  groupId: string,
): string[] {
  const byStudent = firstResultByStudent(saved);
  return Object.keys(grades).filter((uid) => {
    const r = byStudent.get(uid);
    const g = grades[uid];
    return (
      !r ||
      r.score !== g.score ||
      r.maxScore !== g.maxScore ||
      r.groupId !== groupId
    );
  });
}

export const partialGradeMessage = (saved: number, total: number): string =>
  `Grades saved for ${saved} of ${total} members. Try again.`;

const partialReturnMessage = (done: number, total: number): string =>
  `The work was returned, but the grades of ${total - done} of ${total} members are still in the Gradebook. Try again.`;

/** A members' batch failed after the group's own write: the message says how far it got, and trying again finishes. */
export class GroupGradePartialError extends Error {
  constructor(
    public readonly saved: number,
    public readonly total: number,
    public readonly cause?: unknown,
    public readonly kind: "grade" | "return" = "grade",
  ) {
    super(
      kind === "grade"
        ? partialGradeMessage(saved, total)
        : partialReturnMessage(saved, total),
    );
    this.name = "GroupGradePartialError";
  }
}
