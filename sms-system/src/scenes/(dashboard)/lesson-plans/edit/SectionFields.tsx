import {
  ACTIVITY_PHASES,
  emptyActivity,
  totalMinutes,
  type PlanFormErrors,
  type PlanFormValues,
} from "@/lib/lessonPlanForm";
import { LESSON_PLAN_LIMITS as L } from "@/lib/lessonPlanLimits";
import {
  INPUT_CLS,
  RowList,
  SectionFieldset,
  TextArea,
  TextRows,
} from "./fields";

// The plan's sections in the editor, in the order a teacher plans a lesson (LESSON_PLANS_FEATURE_SPEC.md section 3.2).

type Props = {
  values: PlanFormValues;
  errors: PlanFormErrors;
  set: (patch: Partial<PlanFormValues>) => void;
};

function Activities({ values, errors, set }: Props) {
  const total = totalMinutes(values.activities);
  return (
    <SectionFieldset
      title="Activities and procedures"
      hint="How the lesson will be taught, in order, with the minutes each takes."
      error={errors.activities}
    >
      <RowList
        rows={values.activities}
        max={L.activities}
        addLabel="Add an activity"
        rowLabel={(i) => `activity ${i + 1}`}
        blank={emptyActivity}
        onChange={(activities) => set({ activities })}
        render={(row, update, i) => (
          <div className="grid gap-2 rounded-md border border-gray-200 p-2 sm:grid-cols-[10rem_1fr_6rem] dark:border-gray-700">
            <select
              aria-label={`Activity ${i + 1} phase`}
              value={row.phase}
              onChange={(e) =>
                update({ ...row, phase: e.target.value as typeof row.phase })
              }
              className={INPUT_CLS}
            >
              {ACTIVITY_PHASES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <input
              aria-label={`Activity ${i + 1} title`}
              placeholder="Title"
              value={row.title}
              maxLength={L.activityTitle}
              onChange={(e) => update({ ...row, title: e.target.value })}
              className={INPUT_CLS}
            />
            <input
              aria-label={`Activity ${i + 1} minutes`}
              placeholder="Min"
              type="number"
              min={0}
              max={L.activityMinutes}
              inputMode="numeric"
              value={row.minutes}
              onChange={(e) => update({ ...row, minutes: e.target.value })}
              className={INPUT_CLS}
            />
            <textarea
              aria-label={`Activity ${i + 1} description`}
              placeholder="What happens"
              rows={2}
              maxLength={L.longText}
              value={row.description}
              onChange={(e) => update({ ...row, description: e.target.value })}
              className={`${INPUT_CLS} sm:col-span-3`}
            />
          </div>
        )}
      />
      <p
        className="text-sm text-gray-600 dark:text-gray-300"
        aria-live="polite"
      >
        Total: {total} minutes
      </p>
    </SectionFieldset>
  );
}

function Resources({ values, errors, set }: Props) {
  return (
    <SectionFieldset
      title="Resources"
      hint="Books, handouts, technology, manipulatives and web links."
      error={errors.materials ?? errors.links}
    >
      <TextRows
        label="Material"
        rows={values.materials}
        max={L.materials}
        maxLength={L.itemText}
        addLabel="Add a material"
        onChange={(materials) => set({ materials })}
      />
      <RowList
        rows={values.links}
        max={L.links}
        addLabel="Add a web link"
        rowLabel={(i) => `link ${i + 1}`}
        blank={() => ({ url: "", label: "" })}
        onChange={(links) => set({ links })}
        render={(row, update, i) => (
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              aria-label={`Link ${i + 1} address`}
              placeholder="https://…"
              type="url"
              inputMode="url"
              value={row.url}
              maxLength={L.linkUrl}
              onChange={(e) => update({ ...row, url: e.target.value })}
              className={INPUT_CLS}
            />
            <input
              aria-label={`Link ${i + 1} label`}
              placeholder="Label (optional)"
              value={row.label}
              maxLength={L.linkLabel}
              onChange={(e) => update({ ...row, label: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        )}
      />
    </SectionFieldset>
  );
}

function Assessment({ values, errors, set }: Props) {
  return (
    <SectionFieldset
      title="Assessment"
      hint="How learning will be checked."
      error={errors.assessment ?? errors.successCriteria}
    >
      <RowList
        rows={values.assessment}
        max={L.assessment}
        addLabel="Add an assessment"
        rowLabel={(i) => `assessment ${i + 1}`}
        blank={() => ({ method: "", description: "" })}
        onChange={(assessment) => set({ assessment })}
        render={(row, update, i) => (
          <div className="grid gap-2 sm:grid-cols-[14rem_1fr]">
            <input
              aria-label={`Assessment ${i + 1} method`}
              placeholder="Method (e.g. exit ticket)"
              value={row.method}
              maxLength={L.itemText}
              onChange={(e) => update({ ...row, method: e.target.value })}
              className={INPUT_CLS}
            />
            <input
              aria-label={`Assessment ${i + 1} description`}
              placeholder="Description"
              value={row.description}
              maxLength={L.longText}
              onChange={(e) => update({ ...row, description: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        )}
      />
      <TextArea
        label="Success criteria"
        value={values.successCriteria}
        maxLength={L.longText}
        onChange={(successCriteria) => set({ successCriteria })}
      />
    </SectionFieldset>
  );
}

export default function SectionFields(props: Props) {
  const { values, errors, set } = props;
  const d = values.differentiation;
  return (
    <>
      <SectionFieldset
        title="Learning objectives"
        hint="What students will learn. At least one."
        error={errors.objectives}
      >
        <TextRows
          label="Objective"
          rows={values.objectives}
          max={L.objectives}
          maxLength={L.itemText}
          addLabel="Add an objective"
          onChange={(objectives) => set({ objectives })}
        />
      </SectionFieldset>
      <SectionFieldset title="Key concepts" error={errors.keyConcepts}>
        <TextRows
          label="Concept"
          rows={values.keyConcepts}
          max={L.keyConcepts}
          maxLength={L.itemText}
          addLabel="Add a concept"
          onChange={(keyConcepts) => set({ keyConcepts })}
        />
      </SectionFieldset>
      <SectionFieldset title="Prior knowledge" error={errors.priorKnowledge}>
        <TextArea
          label="What students should already know"
          value={values.priorKnowledge}
          maxLength={L.longText}
          onChange={(priorKnowledge) => set({ priorKnowledge })}
        />
      </SectionFieldset>
      <Activities {...props} />
      <Resources {...props} />
      <Assessment {...props} />
      <SectionFieldset
        title="Differentiation"
        hint="How the lesson adapts for each group of learners."
      >
        <TextArea
          label="Ready"
          rows={2}
          value={d.ready}
          maxLength={L.longText}
          onChange={(ready) => set({ differentiation: { ...d, ready } })}
        />
        <TextArea
          label="Near ready"
          rows={2}
          value={d.nearReady}
          maxLength={L.longText}
          onChange={(nearReady) =>
            set({ differentiation: { ...d, nearReady } })
          }
        />
        <TextArea
          label="Not ready"
          rows={2}
          value={d.notReady}
          maxLength={L.longText}
          onChange={(notReady) => set({ differentiation: { ...d, notReady } })}
        />
      </SectionFieldset>
      <SectionFieldset title="Homework and follow-up" error={errors.homework}>
        <TextArea
          label="What students do next"
          value={values.homework}
          maxLength={L.longText}
          onChange={(homework) => set({ homework })}
        />
      </SectionFieldset>
      <SectionFieldset title="Notes" error={errors.notes}>
        <TextArea
          label="Anything else"
          value={values.notes}
          maxLength={L.longText}
          onChange={(notes) => set({ notes })}
        />
      </SectionFieldset>
    </>
  );
}
