import { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import RouteFallback from "@/components/RouteFallback";
import { useAuth } from "@/lib/AuthContext";
import { useDeviceOnline } from "@/hooks/useDeviceOnline";
import { useNavigationGuard } from "@/hooks/useNavigationGuard";
import {
  lessonPlanTemplateKey,
  useLessonPlanTemplate,
} from "@/hooks/useLessonPlanTemplate";
import {
  OPTIONAL_SECTIONS,
  SECTION_KEYS,
  TEMPLATE_HEADING_MAX,
  sectionName,
  validateTemplate,
  type DifferentiationLabels,
  type PlanTemplate,
  type SectionKey,
  type TemplateErrors,
} from "@/lib/lessonPlanTemplate";
import { saveLessonPlanTemplate } from "@/lib/lessonPlanTemplateSave";

// The school's lesson plan template (LESSON_PLANS_FEATURE_SPEC.md section 6.1, L9 and O8), for admins: each section's
// heading, which optional sections show, and the differentiation labels. Saving raises the version, so plans written
// with the older one show as possibly outdated until their authors save them again or an admin confirms them.

const INPUT_CLS =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-sky-400 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-sky-700 px-4 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-50";

function SectionRow({
  sectionKey,
  value,
  error,
  onChange,
}: {
  sectionKey: SectionKey;
  value: PlanTemplate["sections"][SectionKey];
  error?: string;
  onChange: (next: PlanTemplate["sections"][SectionKey]) => void;
}) {
  const id = useId();
  const optional = OPTIONAL_SECTIONS.includes(sectionKey);
  return (
    <div className="flex flex-col gap-2 rounded-md border border-gray-200 p-3 sm:flex-row sm:items-end dark:border-gray-700">
      <div className="flex flex-1 flex-col gap-1">
        <label htmlFor={id} className="text-sm font-medium">
          {sectionName(sectionKey)}: heading
        </label>
        <input
          id={id}
          value={value.heading}
          maxLength={TEMPLATE_HEADING_MAX}
          onChange={(e) => onChange({ ...value, heading: e.target.value })}
          aria-invalid={!!error}
          className={INPUT_CLS}
        />
        {error && (
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        )}
      </div>
      {optional ? (
        <label className="flex min-h-11 items-center gap-2 text-sm sm:w-40">
          <input
            type="checkbox"
            checked={value.shown}
            onChange={(e) => onChange({ ...value, shown: e.target.checked })}
            className="h-4 w-4"
          />
          Show this section
        </label>
      ) : (
        <p className="text-sm text-gray-600 sm:w-40 dark:text-gray-300">
          Always shown
        </p>
      )}
    </div>
  );
}

function LabelFields({
  labels,
  error,
  onChange,
}: {
  labels: DifferentiationLabels;
  error?: string;
  onChange: (next: DifferentiationLabels) => void;
}) {
  const id = useId();
  const keys: [keyof DifferentiationLabels, string][] = [
    ["ready", "First group"],
    ["nearReady", "Second group"],
    ["notReady", "Third group"],
  ];
  return (
    <fieldset className="flex flex-col gap-2 rounded-md border border-gray-200 p-3 dark:border-gray-700">
      <legend className="px-1 text-sm font-semibold">
        Differentiation groups
      </legend>
      <div className="grid gap-3 sm:grid-cols-3">
        {keys.map(([key, label]) => (
          <div key={key} className="flex flex-col gap-1">
            <label htmlFor={`${id}-${key}`} className="text-sm font-medium">
              {label}
            </label>
            <input
              id={`${id}-${key}`}
              value={labels[key]}
              maxLength={TEMPLATE_HEADING_MAX}
              onChange={(e) => onChange({ ...labels, [key]: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        ))}
      </div>
      {error && (
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      )}
    </fieldset>
  );
}

function useTemplateEditor(saved: PlanTemplate) {
  const { institutionId, user } = useAuth();
  const client = useQueryClient();
  const [edited, setEdited] = useState<PlanTemplate>(saved);
  const [errors, setErrors] = useState<TemplateErrors>({});
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // A newer saved template (another admin's, or this one's after saving) replaces what is shown.
  useEffect(() => setEdited(saved), [saved]);
  const dirty = JSON.stringify(edited) !== JSON.stringify(saved);

  const save = async () => {
    const found = validateTemplate(edited);
    setErrors(found);
    if (Object.keys(found).length > 0 || !institutionId || !user) {
      setStatus("Some headings need attention.");
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      const version = await saveLessonPlanTemplate(
        institutionId,
        user.uid,
        edited,
      );
      await client.invalidateQueries({
        queryKey: lessonPlanTemplateKey(institutionId),
      });
      setStatus(`Saved as version ${version}.`);
    } catch {
      setStatus(
        "The template didn't save. Someone may have changed it meanwhile: reload the page and try again.",
      );
    } finally {
      setSaving(false);
    }
  };
  return { edited, setEdited, errors, status, saving, dirty, save };
}

function TemplateForm({ saved }: { saved: PlanTemplate }) {
  const online = useDeviceOnline();
  const t = useTemplateEditor(saved);
  useNavigationGuard(t.dirty && !t.saving, "The template has unsaved changes.");
  const setSection = (
    key: SectionKey,
    value: PlanTemplate["sections"][SectionKey],
  ) =>
    t.setEdited((e) => ({ ...e, sections: { ...e.sections, [key]: value } }));
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void t.save();
      }}
      noValidate
    >
      {SECTION_KEYS.map((key) => (
        <SectionRow
          key={key}
          sectionKey={key}
          value={t.edited.sections[key]}
          error={t.errors[key]}
          onChange={(value) => setSection(key, value)}
        />
      ))}
      <LabelFields
        labels={t.edited.differentiationLabels}
        error={t.errors.labels}
        onChange={(differentiationLabels) =>
          t.setEdited((e) => ({ ...e, differentiationLabels }))
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className={PRIMARY}
          disabled={!online || t.saving || !t.dirty}
        >
          {t.saving ? "Saving…" : "Save template"}
        </button>
        <p className="text-sm" aria-live="polite">
          {online
            ? t.status
            : "You're offline. Saving the template needs the internet."}
        </p>
      </div>
    </form>
  );
}

const LessonPlanTemplatePage = () => {
  const { template, loading } = useLessonPlanTemplate();
  if (loading) return <RouteFallback />;
  return (
    <div className="m-2 sm:m-4 flex flex-col gap-4 rounded-md bg-white p-3 sm:p-6 dark:bg-gray-800">
      <Link
        to="/dashboard/lesson-plans"
        className="self-start text-sm text-sky-700 underline dark:text-sky-300"
      >
        ← Back to lesson plans
      </Link>
      <h1 className="text-xl font-semibold">School lesson plan template</h1>
      <p className="text-sm text-gray-600 dark:text-gray-300">
        Rename the sections of every lesson plan, and choose which optional
        sections teachers fill in. A hidden section still shows on a plan that
        already has something in it. Saving marks plans written with the older
        template as possibly outdated, until they are saved again or confirmed.{" "}
        {template.version > 0
          ? `This is version ${template.version}.`
          : "The school uses the built-in template."}
      </p>
      <TemplateForm saved={template} />
    </div>
  );
};

export default LessonPlanTemplatePage;
