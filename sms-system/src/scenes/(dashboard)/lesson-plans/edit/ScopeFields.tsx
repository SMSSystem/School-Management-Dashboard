import { useId } from "react";
import PickerField, { type PickerLook } from "@/components/forms/PickerField";
import NameCheckList from "@/components/forms/NameCheckList";
import { ROOMY_FIELD_CLS } from "@/components/forms/exam/examFormStyles";
import { namedOptions } from "@/lib/pickerOptions";
import { LESSON_PLAN_LIMITS as L } from "@/lib/lessonPlanLimits";
import type { PlanFormErrors, PlanFormValues } from "@/lib/lessonPlanForm";
import { INPUT_CLS, LABEL_CLS, RowList, SectionFieldset } from "./fields";

// What the plan is for and when (LESSON_PLANS_FEATURE_SPEC.md section 3.1): its title, subject, classes, term or time
// block, and lesson dates, with the week worked out from the first date.

const LOOK: PickerLook = {
  box: ROOMY_FIELD_CLS,
  label: LABEL_CLS,
  select: INPUT_CLS,
};

type Named = { id: string; name: string };

export default function ScopeFields({
  values,
  errors,
  set,
  subjects,
  classes,
  terms,
  termLabel,
  week,
}: {
  values: PlanFormValues;
  errors: PlanFormErrors;
  set: (patch: Partial<PlanFormValues>) => void;
  subjects: readonly Named[];
  /** The classes offered for the chosen subject (the ones this person teaches it to). */
  classes: Named[];
  terms: readonly Named[];
  termLabel: string;
  week: number | null;
}) {
  const titleId = useId();
  const chosen = values.classIds;
  const toggleClass = (id: string) =>
    set({
      classIds: chosen.includes(id)
        ? chosen.filter((c) => c !== id)
        : [...chosen, id],
    });
  return (
    <SectionFieldset title="The lesson">
      <div className="flex flex-col gap-1">
        <label htmlFor={titleId} className={LABEL_CLS}>
          Title
        </label>
        <input
          id={titleId}
          value={values.title}
          maxLength={L.title}
          onChange={(e) => set({ title: e.target.value })}
          className={INPUT_CLS}
          aria-invalid={!!errors.title}
        />
        {errors.title && (
          <p className="text-sm text-red-600 dark:text-red-400">
            {errors.title}
          </p>
        )}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <PickerField
          name="subjectId"
          label="Subject"
          placeholder="Select a subject"
          options={namedOptions(subjects)}
          value={values.subjectId}
          onChange={(subjectId) => set({ subjectId, classIds: [] })}
          error={errors.subjectId}
          look={LOOK}
        />
        <PickerField
          name="termId"
          label={termLabel}
          placeholder={`Select a ${termLabel.toLowerCase()}`}
          options={namedOptions(terms)}
          value={values.termId}
          onChange={(termId) => set({ termId })}
          error={errors.termId}
          look={LOOK}
        />
      </div>
      <div className="flex flex-col gap-1">
        <span className={LABEL_CLS}>Classes (up to {L.classes})</span>
        <NameCheckList
          label="Classes"
          classes={classes}
          selectedIds={values.classIds}
          onToggle={(id) => toggleClass(id)}
          emptyText={
            values.subjectId
              ? "No classes take this subject with you."
              : "Choose a subject first."
          }
        />
        {errors.classIds && (
          <p className="text-sm text-red-600 dark:text-red-400">
            {errors.classIds}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <span className={LABEL_CLS}>Lesson dates (up to {L.lessonDates})</span>
        <RowList
          rows={values.lessonDates}
          max={L.lessonDates}
          addLabel="Add a lesson date"
          rowLabel={(i) => `lesson date ${i + 1}`}
          blank={() => ""}
          onChange={(lessonDates) => set({ lessonDates })}
          render={(row, update, i) => (
            <input
              type="date"
              aria-label={`Lesson date ${i + 1}`}
              value={row}
              onChange={(e) => update(e.target.value)}
              className={INPUT_CLS}
            />
          )}
        />
        {errors.lessonDates && (
          <p className="text-sm text-red-600 dark:text-red-400">
            {errors.lessonDates}
          </p>
        )}
        <p
          className="text-sm text-gray-600 dark:text-gray-300"
          aria-live="polite"
        >
          {week
            ? `Week ${week} of the ${termLabel.toLowerCase()}`
            : "The week shows once a date and a " +
              termLabel.toLowerCase() +
              " are chosen."}
        </p>
      </div>
    </SectionFieldset>
  );
}
