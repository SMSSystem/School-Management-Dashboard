import { useId, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  ROOMY_INPUT_CLS,
  ROOMY_LABEL_CLS,
} from "@/components/forms/exam/examFormStyles";

// The lesson plan editor's building blocks (LESSON_PLANS_FEATURE_SPEC.md section 11.4): a titled section (a fieldset with
// a legend), a labelled text area, and a list of rows to add to and remove from. Every control is at least 44 px tall and
// labelled for screen readers; errors are tied to their field.

export const INPUT_CLS = ROOMY_INPUT_CLS;
export const LABEL_CLS = ROOMY_LABEL_CLS;
const ICON_BTN =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-40 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700";
const ADD_BTN =
  "inline-flex min-h-11 items-center gap-2 self-start rounded-md border border-dashed border-gray-400 px-3 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40 dark:border-gray-500 dark:text-gray-200 dark:hover:bg-gray-700";

export function SectionFieldset({
  title,
  hint,
  error,
  tourId,
  children,
}: {
  title: string;
  hint?: string;
  error?: string;
  /** The id the editor's tour spotlights (lib/lessonPlanEditorTourSteps.ts). */
  tourId?: string;
  children: ReactNode;
}) {
  const errorId = useId();
  return (
    <fieldset
      id={tourId}
      className="flex flex-col gap-3 rounded-lg border border-gray-200 p-3 sm:p-4 dark:border-gray-700"
      aria-describedby={error ? errorId : undefined}
    >
      <legend className="px-1 text-base font-semibold">{title}</legend>
      {hint && (
        <p className="text-xs text-gray-500 dark:text-gray-400">{hint}</p>
      )}
      {children}
      {error && (
        <p id={errorId} className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  rows = 3,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  maxLength: number;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={LABEL_CLS}>
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={INPUT_CLS}
      />
    </div>
  );
}

/** Rows the teacher can add to and remove from; `render` draws one row's inputs. At least one row always stays. */
export function RowList<T>({
  rows,
  max,
  addLabel,
  rowLabel,
  blank,
  onChange,
  render,
}: {
  rows: T[];
  max: number;
  addLabel: string;
  /** Names a row for its remove button, such as "objective 2". */
  rowLabel: (index: number) => string;
  blank: () => T;
  onChange: (rows: T[]) => void;
  render: (row: T, update: (next: T) => void, index: number) => ReactNode;
}) {
  const update = (i: number) => (next: T) =>
    onChange(rows.map((r, j) => (j === i ? next : r)));
  const remove = (i: number) =>
    onChange(rows.length > 1 ? rows.filter((_, j) => j !== i) : [blank()]);
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col gap-2">
        {rows.map((row, i) => (
          <li key={i} className="flex items-start gap-2">
            <div className="min-w-0 flex-1">{render(row, update(i), i)}</div>
            <button
              type="button"
              className={ICON_BTN}
              onClick={() => remove(i)}
              aria-label={`Remove ${rowLabel(i)}`}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className={ADD_BTN}
        disabled={rows.length >= max}
        onClick={() => onChange([...rows, blank()])}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        {addLabel}
      </button>
    </div>
  );
}

/** A list of one-line texts: objectives, key concepts, materials. */
export function TextRows({
  label,
  rows,
  max,
  maxLength,
  addLabel,
  onChange,
}: {
  label: string;
  rows: string[];
  max: number;
  maxLength: number;
  addLabel: string;
  onChange: (rows: string[]) => void;
}) {
  return (
    <RowList
      rows={rows}
      max={max}
      addLabel={addLabel}
      rowLabel={(i) => `${label.toLowerCase()} ${i + 1}`}
      blank={() => ""}
      onChange={onChange}
      render={(row, update, i) => (
        <input
          aria-label={`${label} ${i + 1}`}
          value={row}
          maxLength={maxLength}
          onChange={(e) => update(e.target.value)}
          className={INPUT_CLS}
        />
      )}
    />
  );
}
