import { useId } from "react";
import PickerField, { type PickerLook } from "@/components/forms/PickerField";
import NameCheckList from "@/components/forms/NameCheckList";
import { ROOMY_FIELD_CLS } from "@/components/forms/exam/examFormStyles";
import { namedOptions } from "@/lib/pickerOptions";
import { LESSON_PLAN_LIMITS as L } from "@/lib/lessonPlanLimits";
import type { PlanFormErrors, PlanFormValues } from "@/lib/lessonPlanForm";
import { INPUT_CLS, LABEL_CLS, RowList, SectionFieldset } from "./fields";
import { dateWarningText } from "@/lib/lessonPlanDates";
import type { usePlanTiming } from "./usePlanTiming";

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
  timing,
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
  timing: ReturnType<typeof usePlanTiming>;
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
    <SectionFieldset title="The lesson" tourId="tour-plan-editor-scope">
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
          // The slots belong to the subject and term they were chosen for.
          onChange={(subjectId) =>
            set({ subjectId, classIds: [], slotIds: [] })
          }
          error={errors.subjectId}
          look={LOOK}
        />
        <PickerField
          name="termId"
          label={termLabel}
          placeholder={`Select a ${termLabel.toLowerCase()}`}
          options={namedOptions(terms)}
          value={values.termId}
          onChange={(termId) => set({ termId, slotIds: [] })}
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
      <div id="tour-plan-editor-dates" className="flex flex-col gap-1">
        <span className={LABEL_CLS}>Lesson dates (up to {L.lessonDates})</span>
        <RowList
          rows={values.lessonDates}
          max={L.lessonDates}
          addLabel="Add a lesson date"
          rowLabel={(i) => `lesson date ${i + 1}`}
          blank={() => ""}
          onChange={(lessonDates) => set({ lessonDates })}
          render={(row, update, i) => (
            <div className="flex w-full flex-col gap-1">
              <input
                type="date"
                aria-label={`Lesson date ${i + 1}`}
                value={row}
                onChange={(e) => update(e.target.value)}
                className={INPUT_CLS}
              />
              {/* Warnings, never errors: the date can still be saved (L5). */}
              <p
                className="text-sm text-amber-800 dark:text-amber-200"
                aria-live="polite"
              >
                {(timing.warningsByDate[row] ?? [])
                  .map((w) => dateWarningText(w, termLabel))
                  .join(" ")}
              </p>
            </div>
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
      <SlotChoices
        values={values}
        set={set}
        timing={timing}
        termLabel={termLabel}
      />
    </SectionFieldset>
  );
}

// The timetable slots the lesson dates match (L4): this person's slots for the subject and classes in that term or
// time block, up to 10. Saved with their labels, so the plan shows them without reading the timetable. A chosen slot
// the timetable no longer offers stays listed, ticked, so it can be removed.
function SlotChoices({
  values,
  set,
  timing,
  termLabel,
}: {
  values: PlanFormValues;
  set: (patch: Partial<PlanFormValues>) => void;
  timing: ReturnType<typeof usePlanTiming>;
  termLabel: string;
}) {
  if (!values.termId || !values.subjectId) return null;
  const toggle = (id: string) =>
    set({
      slotIds: values.slotIds.includes(id)
        ? values.slotIds.filter((s) => s !== id)
        : [...values.slotIds, id].slice(0, L.slots),
    });
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className={LABEL_CLS}>Timetable slots (optional)</legend>
      {timing.slotsLoading ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">Loading…</p>
      ) : timing.slotRows.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          You have no timetable slots for this subject and these classes in this{" "}
          {termLabel.toLowerCase()}.
        </p>
      ) : (
        timing.slotRows.map((slot) => (
          <label
            key={slot.id}
            className="flex min-h-11 items-center gap-2 text-sm"
          >
            <input
              type="checkbox"
              checked={values.slotIds.includes(slot.id)}
              onChange={() => toggle(slot.id)}
              className="h-4 w-4"
            />
            {slot.label}
            {slot.missing && " (not in the timetable now)"}
          </label>
        ))
      )}
    </fieldset>
  );
}
