import DialogShell from "@/components/DialogShell";
import type { Assignment } from "@/lib/assignmentDetailLogic";
import { asSubmission } from "@/lib/groupWorkPanel";
import type { GroupGrading } from "@/hooks/useGroupGrading";
import { RubricScorePicker } from "./RubricScorePicker";
import { ReturnForResubmission } from "./ReturnForResubmission";
import { SubmissionFiles } from "./SubmissionFiles";
import { GradeActions, RubricAndScore } from "./GradeDialog";
import { fillWhen, INPUT_CLS } from "./gradeFill";

const LABEL_CLS = "text-xs text-gray-600 dark:text-gray-300";

// Grade a group's work (GROUP_WORK_SPEC.md section 6, PR W3b1): its members, files and who sent it, then Shared (one
// grade and feedback for every member) or Individual (a grade each, with optional feedback), starting from the
// assignment's default or the mode it was last graded in (GW9). The rubric is scored once for the group (GW10); in
// Individual mode its score fills every member's score, which each can change. Graded work can be returned, off after
// closing (S40) or at attempt 20 (S27). Saving needs the server, so it waits while offline.
export function GroupGradeDialog({
  g,
  assignment,
  columnMaxScore,
}: {
  g: GroupGrading;
  assignment: Assignment;
  columnMaxScore: number | null;
}) {
  const { row, form, submission } = g;
  if (!row || !form) return null;
  const busy = g.saving || g.loadingOwn;
  return (
    <DialogShell
      title={`Grade — ${row.name}`}
      onClose={g.close}
      busy={g.saving}
    >
      <p className="text-sm text-gray-700 dark:text-gray-300">
        Members: {row.members.map((m) => m.name).join(", ")}
      </p>
      {row.submittedByName && (
        <p className="text-xs text-gray-600 dark:text-gray-300">
          Submitted by {row.submittedByName}
        </p>
      )}
      {submission && (
        <SubmissionFiles
          submission={asSubmission(submission)}
          canDownload
          downloadAllName={`${row.name} - ${assignment.title}`}
        />
      )}

      <fieldset className="flex flex-wrap items-center gap-4">
        <legend className="text-xs font-medium text-gray-700 dark:text-gray-200 mb-1">
          Grade the group
        </legend>
        {(["shared", "individual"] as const).map((mode) => (
          <label
            key={mode}
            className="flex items-center gap-2 text-sm min-h-11"
          >
            <input
              type="radio"
              name="group-grade-mode"
              value={mode}
              checked={form.mode === mode}
              onChange={() => g.setMode(mode)}
              disabled={busy}
            />
            {mode === "shared"
              ? "Shared: one grade for everyone"
              : "Individual: a grade each"}
          </label>
        ))}
      </fieldset>

      {form.mode === "shared" ? (
        <>
          <RubricAndScore
            assignment={assignment}
            criteria={g.criteria}
            rubricPicks={g.picks}
            setRubricPicks={g.pick}
            gradebookColumnMaxScore={columnMaxScore}
            gradeScore={form.score}
            setGradeScore={(score) => g.update({ score })}
            gradeMaxScore={form.maxScore}
            setGradeMaxScore={(maxScore) => g.update({ maxScore })}
            gradingLoading={busy}
          />
          <div className="flex flex-col gap-2">
            <label htmlFor="group-grade-feedback" className={LABEL_CLS}>
              Feedback (optional)
            </label>
            <textarea
              id="group-grade-feedback"
              value={form.feedback}
              onChange={(e) => g.update({ feedback: e.target.value })}
              rows={3}
              className={INPUT_CLS}
            />
          </div>
        </>
      ) : (
        <IndividualGrades
          g={g}
          assignment={assignment}
          columnMaxScore={columnMaxScore}
          busy={busy}
        />
      )}

      {g.loadingOwn && (
        <p role="status" className={LABEL_CLS}>
          Loading the members' grades…
        </p>
      )}
      <GradeActions
        gradingError={g.error}
        gradingLoading={busy}
        onCancel={g.close}
        onSave={g.save}
        saveLabel={g.retry ? "Try again" : "Save Grade"}
        saveDisabled={g.loadFailed}
      />

      {submission && (submission.status === "graded" || g.returnUnfinished) && (
        <ReturnForResubmission
          submission={asSubmission(submission)}
          closeAtMs={assignment.submissionsCloseAt?.toMillis()}
          onReturn={g.returnWork}
          disabled={busy}
          who="the group"
        />
      )}
    </DialogShell>
  );
}

// Individual mode: the rubric once (its score fills every member's), the maximum, and a row per member.
function IndividualGrades({
  g,
  assignment,
  columnMaxScore,
  busy,
}: {
  g: GroupGrading;
  assignment: Assignment;
  columnMaxScore: number | null;
  busy: boolean;
}) {
  const form = g.form;
  if (!form || !g.row) return null;
  const onPicks = (picks: typeof g.picks) => {
    g.pick(picks);
    const next = fillWhen(
      "any",
      assignment,
      g.criteria,
      picks,
      columnMaxScore,
      form.maxScore,
    );
    if (next) g.setRubricScore(next.score, next.maxScore);
  };
  return (
    <>
      {g.criteria.length > 0 && (
        <RubricScorePicker
          criteria={g.criteria}
          picks={g.picks}
          onChange={onPicks}
          disabled={busy}
        />
      )}
      <p className={LABEL_CLS}>
        Out of {form.maxScore || "—"}
        {assignment.gradingMode === "gradebook" &&
          ", fixed to the linked Gradebook column"}
        .
        {g.criteria.length > 0 &&
          " The rubric's score fills each member's; change any of them."}
      </p>
      <ul className="flex flex-col gap-3">
        {g.row.members.map((m) => {
          const r = form.members[m.uid] ?? { score: "", feedback: "" };
          const id = `member-${m.uid}`;
          return (
            <li key={m.uid}>
              <fieldset className="flex flex-col gap-2 rounded-md p-3 ring-1 ring-gray-200 dark:ring-gray-700">
                <legend className="text-sm font-medium px-1">{m.name}</legend>
                <label htmlFor={`${id}-score`} className={LABEL_CLS}>
                  Score
                </label>
                <input
                  id={`${id}-score`}
                  type="number"
                  min={0}
                  value={r.score}
                  onChange={(e) =>
                    g.setMember(m.uid, { score: e.target.value })
                  }
                  disabled={busy}
                  className={INPUT_CLS}
                />
                <label htmlFor={`${id}-feedback`} className={LABEL_CLS}>
                  Feedback for {m.name} (optional)
                </label>
                <textarea
                  id={`${id}-feedback`}
                  value={r.feedback}
                  onChange={(e) =>
                    g.setMember(m.uid, { feedback: e.target.value })
                  }
                  rows={2}
                  disabled={busy}
                  className={INPUT_CLS}
                />
              </fieldset>
            </li>
          );
        })}
      </ul>
    </>
  );
}
