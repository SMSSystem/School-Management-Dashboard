import { useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/lib/AuthContext";
import {
  effectivePicks,
  type Assignment,
  type Rubric,
} from "@/lib/assignmentDetailLogic";
import { asSubmission } from "@/lib/groupWorkPanel";
import {
  gradeGroupSubmission,
  returnGroupSubmission,
} from "@/lib/groupGrading";
import {
  GroupGradeIncompleteError,
  GroupGradePartialError,
  type GroupGradeMode,
  type MemberGrade,
} from "@/lib/groupGradingPlan";
import {
  groupGradeToSave,
  readsMemberGrades,
  startingGroupForm,
  switchMode,
  withEveryMemberScore,
  type GroupGradeFormState,
  type MemberRow,
} from "@/lib/groupGradeForm";
import type { RubricPicks } from "@/lib/rubricScoring";
import type { GroupRow, GroupSubmission } from "@/lib/groupRoster";

// The group grade dialog's state and saves (GROUP_WORK_SPEC.md section 6, PR W3b1). It reads the members' own grades
// (one query) only when it opens a group last graded individually (16.4). The group's submission comes from the
// page's live listener, so a retry after a partial save or Return sees what already landed. A failed members' batch
// keeps the dialog open with "Grades saved for {n} of {m} members. Try again." and Save Grade becomes Try again.

const SAVE_FAILED = "Could not save this grade. Please try again.";

export function useGroupGrading(p: {
  assignment: Assignment | null;
  rubric: Rubric | null;
  columnMaxScore: number | null;
  submissions: Readonly<Record<string, GroupSubmission>>;
  onChanged: () => void;
}) {
  const { institutionId, user, displayName } = useAuth();
  const [row, setRow] = useState<GroupRow | null>(null);
  const [form, setForm] = useState<GroupGradeFormState | null>(null);
  const [picks, setPicks] = useState<RubricPicks | null>(null);
  const [loadingOwn, setLoadingOwn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(false);
  const [returnUnfinished, setReturnUnfinished] = useState(false);
  const criteria = p.rubric?.criteria ?? [];
  const submission = row ? (p.submissions[row.groupId] ?? null) : null;

  const close = () => {
    setRow(null);
    setForm(null);
    setError(null);
    setRetry(false);
    setReturnUnfinished(false);
  };

  const open = async (next: GroupRow) => {
    const sub = p.submissions[next.groupId] ?? null;
    const base = {
      submission: sub,
      assignment: p.assignment,
      columnMaxScore: p.columnMaxScore,
      memberIds: sub?.memberIds ?? next.members.map((m) => m.uid),
    };
    setRow(next);
    setPicks(null);
    setError(null);
    setRetry(false);
    setReturnUnfinished(false);
    setForm(startingGroupForm({ ...base, ownGrades: {} }));
    if (!readsMemberGrades(sub) || !institutionId || !p.assignment) return;
    setLoadingOwn(true);
    try {
      const snap = await getDocs(
        collection(
          db,
          `institutions/${institutionId}/assignments/${p.assignment.id}/groupSubmissions/${next.groupId}/memberGrades`,
        ),
      );
      const own: Record<string, MemberGrade> = {};
      snap.docs.forEach((d) => {
        const g = d.data();
        own[d.id] = {
          score: Number(g.grade),
          maxScore: Number(g.maxGrade),
          ...(typeof g.feedback === "string" ? { feedback: g.feedback } : {}),
        };
      });
      setForm(startingGroupForm({ ...base, ownGrades: own }));
    } catch {
      setError("The members' own grades didn't load. Close and try again.");
    } finally {
      setLoadingOwn(false);
    }
  };

  const update = (patch: Partial<GroupGradeFormState>) =>
    setForm((f) => (f ? { ...f, ...patch } : f));
  const setMode = (mode: GroupGradeMode) =>
    setForm((f) => (f ? switchMode(f, mode) : f));
  const setMember = (uid: string, patch: Partial<MemberRow>) =>
    setForm((f) =>
      f
        ? {
            ...f,
            members: { ...f.members, [uid]: { ...f.members[uid], ...patch } },
          }
        : f,
    );
  /** A rubric pick's score: the shared score, and in Individual mode every member's starting score too. */
  const setRubricScore = (score: string, maxScore: string) =>
    setForm((f) => {
      if (!f) return f;
      const next = { ...f, score, maxScore };
      return f.mode === "individual" ? withEveryMemberScore(next, score) : next;
    });
  const pick = (next: RubricPicks) => {
    setPicks(next);
    setError(null);
  };
  const shownPicks = effectivePicks(
    picks,
    criteria,
    submission ? asSubmission(submission) : undefined,
  );

  const groupOf = (r: GroupRow, sub: GroupSubmission) => ({
    groupId: r.groupId,
    setId: p.assignment?.groupWork?.setId ?? "",
    memberIds: sub.memberIds,
    status: sub.status,
    filesRemoved: sub.filesRemoved,
  });

  const save = async () => {
    if (!row || !form || !submission || !p.assignment || !user) return;
    if (!institutionId || institutionId === "*") return;
    const toSave = groupGradeToSave(form, row.members, criteria, shownPicks);
    if ("error" in toSave) return setError(toSave.error);
    setError(null);
    setSaving(true);
    try {
      await gradeGroupSubmission({
        ...toSave,
        institutionId,
        assignment: p.assignment,
        group: groupOf(row, submission),
        memberNames: Object.fromEntries(
          row.members.map((m) => [m.uid, m.name]),
        ),
        graderId: user.uid,
        graderName: displayName || user.uid,
        rubric: p.rubric,
      });
      p.onChanged();
      close();
    } catch (err) {
      const partial = err instanceof GroupGradePartialError;
      setRetry(partial);
      setError(
        partial || err instanceof GroupGradeIncompleteError
          ? (err as Error).message
          : SAVE_FAILED,
      );
    } finally {
      setSaving(false);
    }
  };

  /** Return for resubmission (S19, S36). A partial Return keeps the dialog open so pressing it again finishes. */
  const returnWork = async () => {
    if (!row || !submission || !p.assignment || !user) return;
    if (!institutionId || institutionId === "*") return;
    try {
      await returnGroupSubmission({
        institutionId,
        assignment: p.assignment,
        group: groupOf(row, submission),
        returnedBy: user.uid,
      });
      p.onChanged();
      close();
    } catch (err) {
      if (err instanceof GroupGradePartialError) {
        setError(err.message);
        setReturnUnfinished(true);
      }
      throw err;
    }
  };

  return {
    row,
    submission,
    form,
    picks: shownPicks,
    criteria,
    loadingOwn,
    saving,
    error,
    retry,
    returnUnfinished,
    open,
    close,
    update,
    setMode,
    setMember,
    setRubricScore,
    pick,
    save,
    returnWork,
  };
}

export type GroupGrading = ReturnType<typeof useGroupGrading>;
