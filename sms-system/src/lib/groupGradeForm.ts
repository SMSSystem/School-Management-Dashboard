import {
  gradeToSave,
  gradingFormFor,
  type Assignment,
} from "@/lib/assignmentDetailLogic";
import type { RubricPicks, RubricScoring } from "@/lib/rubricScoring";
import type { RubricCriterion } from "@/types/assessment";
import {
  startingIndividualGrades,
  type GroupGradeMode,
  type MemberGrade,
} from "@/lib/groupGradingPlan";
import type { GroupSubmission } from "@/lib/groupRoster";

// The group grade dialog's form (GROUP_WORK_SPEC.md section 6, GW9, PR W3b1), with no database. A group is graded
// Shared (one score and feedback for every member) or Individual (a score each, with optional feedback). The dialog
// opens in the mode the group was last graded in, else the assignment's default. Individual scores start from each
// member's own grade only when the group was last graded individually: switching back to shared leaves the old own
// grades in place (16.4), so they are never read otherwise. A member with no own grade starts from the shared one.

export type MemberRow = { score: string; feedback: string };

export type GroupGradeFormState = {
  mode: GroupGradeMode;
  score: string;
  maxScore: string;
  feedback: string;
  members: Record<string, MemberRow>;
};

type Person = { uid: string; name: string };

/** The mode the dialog opens in (GW9). */
export function openingMode(
  submission: Pick<GroupSubmission, "gradeMode" | "status"> | null,
  assignment: Pick<Assignment, "groupWork"> | null,
): GroupGradeMode {
  if (submission?.status === "graded" && submission.gradeMode)
    return submission.gradeMode;
  return assignment?.groupWork?.gradeMode === "individual"
    ? "individual"
    : "shared";
}

/** Whether the dialog reads the members' own grades: only for a group last graded individually. */
export function readsMemberGrades(
  submission: Pick<GroupSubmission, "gradeMode" | "status"> | null,
): boolean {
  return (
    submission?.status === "graded" && submission.gradeMode === "individual"
  );
}

const text = (n: number | undefined): string =>
  n === undefined ? "" : String(n);

/** The dialog's starting values. `ownGrades` are the members' memberGrades, read only when `readsMemberGrades`. */
export function startingGroupForm(p: {
  submission: GroupSubmission | null;
  assignment: Pick<Assignment, "groupWork" | "gradingMode"> | null;
  columnMaxScore: number | null;
  memberIds: readonly string[];
  ownGrades: Readonly<Record<string, MemberGrade>>;
}): GroupGradeFormState {
  const graded = p.submission?.status === "graded" ? p.submission : undefined;
  const shared = gradingFormFor(
    graded,
    p.assignment?.gradingMode,
    p.columnMaxScore,
  );
  const sharedGrade: MemberGrade | null =
    graded?.grade !== undefined && graded.maxGrade !== undefined
      ? { score: graded.grade, maxScore: graded.maxGrade }
      : null;
  const own = readsMemberGrades(p.submission) ? p.ownGrades : {};
  const starting = startingIndividualGrades(p.memberIds, sharedGrade, own);
  const members = Object.fromEntries(
    p.memberIds.map((uid) => [
      uid,
      {
        score: text(starting[uid]?.score),
        feedback: starting[uid]?.feedback ?? "",
      },
    ]),
  );
  return {
    mode: openingMode(p.submission, p.assignment),
    ...shared,
    members,
  };
}

/** Switching to Individual copies the shared score into every member still without one (GW9). */
export function switchMode(
  form: GroupGradeFormState,
  mode: GroupGradeMode,
): GroupGradeFormState {
  if (mode === "shared") return { ...form, mode };
  const members = Object.fromEntries(
    Object.entries(form.members).map(([uid, row]) => [
      uid,
      row.score.trim() === "" ? { ...row, score: form.score } : row,
    ]),
  );
  return { ...form, mode, members };
}

/** The rubric's score copied to every member in Individual mode, as the starting value each can change. */
export function withEveryMemberScore(
  form: GroupGradeFormState,
  score: string,
): GroupGradeFormState {
  const members = Object.fromEntries(
    Object.entries(form.members).map(([uid, row]) => [uid, { ...row, score }]),
  );
  return { ...form, members };
}

/** Individual mode's check: every member needs a score from 0 to the maximum (GW9); the first missing one is named. */
export function checkIndividualGrades(
  members: readonly Person[],
  rows: Readonly<Record<string, MemberRow>>,
  maxScoreText: string,
): { error: string } | { grades: Record<string, MemberGrade> } {
  const maxScore = Number(maxScoreText);
  if (!Number.isFinite(maxScore) || maxScore <= 0)
    return { error: "Enter a valid max score." };
  const grades: Record<string, MemberGrade> = {};
  for (const m of members) {
    const row = rows[m.uid];
    const raw = row?.score.trim() ?? "";
    const score = Number(raw);
    if (raw === "" || !Number.isFinite(score) || score < 0)
      return { error: `Enter a grade for ${m.name}.` };
    if (score > maxScore)
      return { error: `${m.name}'s score cannot exceed the max score.` };
    const feedback = row?.feedback.trim();
    grades[m.uid] = { score, maxScore, ...(feedback ? { feedback } : {}) };
  }
  return { grades };
}

/** The members' own grades of a group graded Individually, by member, as the staff roster read them (PR W3b2). */
export type MemberGradesRead = Readonly<
  Record<string, { grade: number; maxGrade: number }>
>;

/**
 * The group row's grade line on the staff roster. In Individual mode it lists each member's own grade, "{name}: {g} /
 * {max}" (PR W3b2), once they have been read; until then, or if they couldn't be, "Graded individually".
 */
export function groupGradeLine(
  submission: Pick<
    GroupSubmission,
    "status" | "gradeMode" | "grade" | "maxGrade"
  > | null,
  members: readonly Person[] = [],
  own: MemberGradesRead | null = null,
): string | null {
  if (!submission) return null;
  if (submission.status !== "graded") return "Not graded yet";
  if (submission.gradeMode === "individual") {
    if (!own || members.length === 0) return "Graded individually";
    return members
      .map((m) => {
        const g = own[m.uid];
        return `${m.name}: ${g ? `${g.grade} / ${g.maxGrade}` : "—"}`;
      })
      .join(" · ");
  }
  return `Grade: ${submission.grade} / ${submission.maxGrade}`;
}

/** What Save Grade sends to gradeGroupSubmission, or the message to show. */
export type GroupGradeToSave = {
  mode: GroupGradeMode;
  shared: MemberGrade | null;
  individual: Record<string, MemberGrade>;
  rubricScoring: RubricScoring | null | undefined;
};

/**
 * Save Grade's checks: the rubric and the maximum as for a student (a part-scored rubric is refused), then the shared
 * score, or in Individual mode each member's (GW9).
 */
export function groupGradeToSave(
  form: GroupGradeFormState,
  members: readonly Person[],
  criteria: RubricCriterion[],
  picks: RubricPicks,
): { error: string } | GroupGradeToSave {
  const individual = form.mode === "individual";
  // Individual mode has no shared score: "0" lets the student's check test only the rubric and the maximum.
  const checked = gradeToSave(
    individual ? "0" : form.score,
    form.maxScore,
    criteria,
    picks,
  );
  if ("error" in checked) return checked;
  const { rubricScoring } = checked;
  if (individual) {
    const each = checkIndividualGrades(members, form.members, form.maxScore);
    if ("error" in each) return each;
    return {
      mode: "individual",
      shared: null,
      individual: each.grades,
      rubricScoring,
    };
  }
  const feedback = form.feedback.trim();
  return {
    mode: "shared",
    shared: {
      score: checked.score,
      maxScore: checked.maxScore,
      ...(feedback ? { feedback } : {}),
    },
    individual: {},
    rubricScoring,
  };
}
