import { useId } from "react";
import FormSection from "./FormSection";
import {
  FULL_ROW_CLS,
  ROOMY_INPUT_CLS,
  ROOMY_LABEL_CLS,
} from "./examFormStyles";
import type {
  FormGradebookMode,
  GradebookChoice,
} from "@/lib/examGradebookChoice";
import type { PickableColumn } from "@/hooks/useExamGradebookOptions";
import { SCHEDULE_MAX_OUT_OF } from "@/lib/examScheduleColumn";

// The exam form's Gradebook section (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 3.1, PRs EG-A2 and EG-B1):
// where an online exam's scores go in the Gradebook. Editable while the exam is a draft; afterwards it shows the choice,
// which is changed on the exam's results screen, in a dialog that reuses this section (`published`, PR EG-C1). A
// schedule-only exam chooses here too (PR EG-C2a): no Exams column, and its own column takes an out-of.

const CHOICES: { mode: FormGradebookMode; label: string; hint: string }[] = [
  {
    mode: "none",
    label: "Not in the Gradebook",
    hint: "Scores stay exam results, as before.",
  },
  {
    mode: "column",
    label: "An existing column",
    hint: "One of this class's empty Gradebook columns.",
  },
  {
    mode: "own_column",
    label: "Its own column",
    hint: "Made when the exam is published, named after it.",
  },
  {
    mode: "exams_average",
    label: "The Exams column",
    hint: "One column for this class's exams, holding each student's average of them.",
  },
];

export default function ExamGradebookFields(p: {
  /** An online exam; a schedule-only exam has no Exams column (EG10) and types its marks in the Gradebook (EG6). */
  online: boolean;
  choice: GradebookChoice;
  onChange: (next: GradebookChoice) => void;
  pickable: PickableColumn[];
  /** The Exams column, or null when this exam will make it at publish. */
  examsColumn: { columnWeight: number; examCount: number } | null;
  loading: boolean;
  error: boolean;
  ready: boolean;
  readOnly: boolean;
  totalPoints: number;
  subjectName: string;
  className: string;
  /** EG13: the choice gives the subject its first Gradebook result. */
  firstGradebookResult: boolean;
  acknowledged: boolean;
  onAcknowledge: (value: boolean) => void;
  problem: string | null;
  /** The exam is published (the results screen's dialog, EG-C1): a column is made on save, not at publish. */
  published?: boolean;
  /** A schedule-only exam in a column was ticked Online: it leaves the column on save (PR EG-C2a). */
  resetForOnline?: boolean;
  /** A schedule-only exam's own column already exists: its out-of and weight are edited in the Gradebook. */
  columnMade?: boolean;
  /** The out-of of the own column a schedule-only exam makes. */
  outOf?: string;
  onOutOfChange?: (value: string) => void;
  /** A schedule-only exam's column was deleted in the Gradebook (PR EG-C2a). */
  columnGone?: boolean;
}) {
  const name = useId();
  const { choice, onChange } = p;
  const choices = p.online
    ? CHOICES
    : CHOICES.filter((c) => c.mode !== "exams_average");
  const picked = p.pickable.find((c) => c.id === choice.columnId);

  if (!p.ready) {
    return (
      <FormSection title="Gradebook" panel>
        <p
          className={`${FULL_ROW_CLS} text-sm text-gray-600 dark:text-gray-300`}
        >
          Choose the term, subject and class to put this exam's scores in the
          Gradebook.
        </p>
      </FormSection>
    );
  }

  return (
    <FormSection title="Gradebook" panel>
      <fieldset
        className={FULL_ROW_CLS}
        disabled={p.readOnly}
        aria-describedby={p.readOnly ? `${name}-locked` : undefined}
      >
        <legend className={ROOMY_LABEL_CLS}>Where this exam's scores go</legend>
        <div className="mt-1 flex flex-col gap-2">
          {choices.map((c) => (
            <label
              key={c.mode}
              className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer"
            >
              <input
                type="radio"
                name={name}
                className="mt-1"
                checked={choice.mode === c.mode}
                onChange={() => onChange({ ...choice, mode: c.mode })}
              />
              <span>
                {c.label}
                <span className="block text-xs text-gray-600 dark:text-gray-400">
                  {choiceHint(c, p.online, p.published)}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {p.readOnly && (
        <p
          id={`${name}-locked`}
          className={`${FULL_ROW_CLS} text-xs text-gray-600 dark:text-gray-400`}
        >
          {p.resetForOnline
            ? "Online exams choose their column again: save this exam, then edit it to choose. Its column stays in the Gradebook as an ordinary column, or is deleted if it has no marks."
            : "This exam is published, so its Gradebook choice is changed on its results screen."}
        </p>
      )}

      {!p.readOnly && choice.mode === "column" && (
        <div className={`${FULL_ROW_CLS} flex flex-col gap-1`}>
          <label htmlFor={`${name}-column`} className={ROOMY_LABEL_CLS}>
            Column
          </label>
          {p.loading ? (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Loading the Gradebook's columns…
            </p>
          ) : p.error ? (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              The Gradebook's columns could not be read. Try again.
            </p>
          ) : p.pickable.length === 0 ? (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              This class has no empty Gradebook column for{" "}
              {p.subjectName || "this subject"}. Choose Its own column instead.
            </p>
          ) : (
            <>
              <select
                id={`${name}-column`}
                className={ROOMY_INPUT_CLS}
                value={choice.columnId}
                onChange={(e) =>
                  onChange({ ...choice, columnId: e.target.value })
                }
              >
                <option value="">Choose a column</option>
                {p.pickable.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} (out of {c.maxScore}, weight {c.columnWeight}%)
                  </option>
                ))}
              </select>
              {picked &&
                p.totalPoints > 0 &&
                picked.maxScore !== p.totalPoints && (
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    Scores will be rescaled from out of {p.totalPoints} to out
                    of {picked.maxScore}, to one decimal place.
                  </p>
                )}
            </>
          )}
        </div>
      )}

      {!p.readOnly && choice.mode === "exams_average" && (
        <ExamsColumnNote column={p.examsColumn} published={p.published} />
      )}

      {!p.readOnly && p.columnGone && (
        <p
          role="note"
          className={`${FULL_ROW_CLS} text-xs text-amber-800 dark:text-amber-300`}
        >
          Its column was deleted in the Gradebook.
          {choice.mode === "own_column" ? " Saving makes it again, empty." : ""}
        </p>
      )}

      {!p.readOnly && (
        <ColumnSettings
          id={name}
          choice={choice}
          onChange={onChange}
          online={p.online}
          examsColumn={p.examsColumn}
          columnMade={p.columnMade}
          outOf={p.outOf}
          onOutOfChange={p.onOutOfChange}
        />
      )}

      {!p.readOnly && p.firstGradebookResult && (
        <div
          role="note"
          className={`${FULL_ROW_CLS} rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-100`}
        >
          <p>
            <strong>{p.subjectName || "This subject"}</strong> in{" "}
            <strong>{p.className || "this class"}</strong> isn't graded in the
            Gradebook yet. Once this exam's scores are in a column, its report
            card counts only Gradebook columns, and won't generate until their
            weights total 100%.
          </p>
          <label className="mt-2 flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={p.acknowledged}
              onChange={(e) => p.onAcknowledge(e.target.checked)}
            />
            I understand
          </label>
        </div>
      )}

      {/* No alert before a column is picked: the empty list already asks for one, and Save says so. */}
      {!p.readOnly &&
        p.problem &&
        !(choice.mode === "column" && !choice.columnId) && (
          <p
            role="alert"
            className={`${FULL_ROW_CLS} text-sm text-red-700 dark:text-red-400`}
          >
            {p.problem}
          </p>
        )}
    </FormSection>
  );
}

/** A choice's hint: when its own column is made, and for a schedule-only exam, where its marks are typed. */
function choiceHint(
  c: { mode: FormGradebookMode; hint: string },
  online: boolean,
  published?: boolean,
): string {
  if (!online && c.mode === "own_column")
    return "Made when you save, named after the exam. Type its marks in the Gradebook.";
  if (!online && c.mode === "column")
    return "One of this class's empty Gradebook columns. Type its marks in the Gradebook.";
  if (published && c.mode === "own_column")
    return "Made when you save, named after the exam.";
  return c.hint;
}

/**
 * What the column the exam makes needs: its weight (EG3) and, for a schedule-only exam, its out-of (EG6); or, once a
 * schedule-only exam's own column exists, where to change them.
 */
function ColumnSettings(p: {
  id: string;
  choice: GradebookChoice;
  onChange: (next: GradebookChoice) => void;
  online: boolean;
  examsColumn: { columnWeight: number } | null;
  columnMade?: boolean;
  outOf?: string;
  onOutOfChange?: (value: string) => void;
}) {
  const { choice } = p;
  if (p.columnMade)
    return (
      <p className={`${FULL_ROW_CLS} text-xs text-gray-600 dark:text-gray-400`}>
        Its column is in the Gradebook. Type its marks there, and change its
        out-of and weight there.
      </p>
    );
  return (
    <>
      {!p.online && choice.mode === "own_column" && (
        <OutOfField
          id={`${p.id}-out-of`}
          value={p.outOf ?? ""}
          onChange={(v) => p.onOutOfChange?.(v)}
        />
      )}
      {makesColumn(choice.mode, p.examsColumn) && (
        <WeightField
          id={`${p.id}-weight`}
          value={choice.weight}
          onChange={(weight) => p.onChange({ ...choice, weight })}
        />
      )}
    </>
  );
}

/** The out-of of a schedule-only exam's own column (EG6). */
function OutOfField(p: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={p.id} className={ROOMY_LABEL_CLS}>
        Column out of
      </label>
      <input
        id={p.id}
        type="number"
        min={1}
        max={SCHEDULE_MAX_OUT_OF}
        step={1}
        className={ROOMY_INPUT_CLS}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
      />
    </div>
  );
}

/** Whether the choice makes a column at publish, so the form asks for its weight (EG3). */
const makesColumn = (
  mode: FormGradebookMode,
  examsColumn: { columnWeight: number } | null,
) => mode === "own_column" || (mode === "exams_average" && !examsColumn);

/** What the Exams column is, and its weight once another exam made it (EG8, EG9). */
function ExamsColumnNote({
  column,
  published,
}: {
  column: { columnWeight: number; examCount: number } | null;
  published?: boolean;
}) {
  const exams = column?.examCount === 1 ? "exam" : "exams";
  return (
    <p className={`${FULL_ROW_CLS} text-xs text-gray-600 dark:text-gray-400`}>
      {column
        ? `The Exams column has a weight of ${column.columnWeight}% and is used by ${column.examCount} ${exams}. Change its weight in the Gradebook.`
        : `The Exams column is made out of 100 when ${published ? "you save" : "this exam is published"}.`}{" "}
      A student's mark is the average of their exam percentages. A missed exam
      counts as 0 once the exam is finalized.
    </p>
  );
}

/** The weight of the column the exam makes (EG3). */
function WeightField(p: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={p.id} className={ROOMY_LABEL_CLS}>
        Column weight (%)
      </label>
      <input
        id={p.id}
        type="number"
        min={0}
        max={100}
        step={1}
        className={ROOMY_INPUT_CLS}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
      />
      <p className="text-xs text-gray-600 dark:text-gray-400">
        Report cards need the Gradebook's column weights to total 100%. You can
        change the weight later in the Gradebook.
      </p>
    </div>
  );
}
