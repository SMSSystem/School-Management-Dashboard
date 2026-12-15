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

// The exam form's Gradebook section (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 3.1, PR EG-A2): where an
// online exam's scores go in the Gradebook. Editable while the exam is a draft; afterwards it shows the choice.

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
];

export default function ExamGradebookFields(p: {
  /** The section shows only for an online exam (schedule-only exams join in EG-C). */
  online: boolean;
  choice: GradebookChoice;
  onChange: (next: GradebookChoice) => void;
  pickable: PickableColumn[];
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
}) {
  const name = useId();
  if (!p.online) return null;
  const { choice, onChange } = p;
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
          {CHOICES.map((c) => (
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
                  {c.hint}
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
          This exam is published, so its Gradebook choice is fixed. Changing it
          comes in a later update.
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

      {!p.readOnly && choice.mode === "own_column" && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${name}-weight`} className={ROOMY_LABEL_CLS}>
            Column weight (%)
          </label>
          <input
            id={`${name}-weight`}
            type="number"
            min={0}
            max={100}
            step={1}
            className={ROOMY_INPUT_CLS}
            value={choice.weight}
            onChange={(e) => onChange({ ...choice, weight: e.target.value })}
          />
          <p className="text-xs text-gray-600 dark:text-gray-400">
            Report cards need the Gradebook's column weights to total 100%. You
            can change the weight later in the Gradebook.
          </p>
        </div>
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
