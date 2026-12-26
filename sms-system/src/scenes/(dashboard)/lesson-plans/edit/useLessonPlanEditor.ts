import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useCurrentTerm } from "@/lib/CurrentTermContext";
import { useLessonPlan } from "@/hooks/useLessonPlan";
import {
  cleanDates,
  emptyPlanForm,
  formsDiffer,
  withFormDefaults,
  planFormFrom,
  validatePlanForm,
  type PlanFormErrors,
  type PlanFormValues,
} from "@/lib/lessonPlanForm";
import { lessonPlanWeek } from "@/lib/lessonPlanWeek";
import { planActions } from "@/lib/lessonPlanStatus";
import {
  clearLessonPlanDraft,
  lessonPlanDraftKey,
  readLessonPlanDraft,
  writeLessonPlanDraft,
  type LessonPlanDraft,
} from "@/lib/lessonPlanDraft";
import { saveLessonPlan, type PlanNames } from "@/lib/lessonPlanSave";
import { planActorFrom } from "../planActor";
import { usePlanFiles } from "./usePlanFiles";
import { usePlanTiming } from "./usePlanTiming";
import { BlobBudgetError } from "@/lib/blobStore";
import { uploadProgressLabel } from "@/lib/recordFiles/recordFileLimits";
import { fileEditChanged, type PlanFileEdit } from "@/lib/lessonPlanFiles";
import { namesFor, useScopeOptions } from "./editorScope";
import type { SavedScope } from "@/lib/lessonPlanScope";
import { useLessonPlanTemplate } from "@/hooks/useLessonPlanTemplate";
import { savedTemplateVersion } from "@/lib/lessonPlanTemplate";
import { duplicateFormFrom, keepOfferedScope } from "@/lib/lessonPlanDuplicate";

/** Whether this person may edit the saved plan now (its author, while a draft or returned). */
function mayEdit(
  plan: Parameters<typeof planActions>[0] | null,
  auth: ReturnType<typeof useAuth>,
) {
  if (!plan) return false;
  const viewer = {
    uid: auth.user?.uid ?? "",
    role: auth.role,
    departmentId: auth.departmentId,
  };
  return planActions(plan, viewer).edit;
}

/**
 * Saving: the checks first, then one write (lessonPlanSave.ts); on success the tab draft is cleared and the plan opens.
 * A failed save keeps the typing on this tab.
 */
function usePlanSaver(
  actor: ReturnType<typeof planActorFrom>,
  planId: string | undefined,
  copiedFrom: string | undefined,
  draftKey: string,
  onSaved: (values: PlanFormValues) => void,
) {
  const navigate = useNavigate();
  const [errors, setErrors] = useState<PlanFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [upload, setUpload] = useState<string | null>(null);

  const save = async (
    values: PlanFormValues,
    names: PlanNames,
    next: "submitted" | "ready" | null,
    files: PlanFileEdit,
  ) => {
    if (!actor) return;
    const found = validatePlanForm(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setSaveError("Some fields need attention.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const id = await saveLessonPlan(actor, planId, values, names, next, {
        copiedFrom,
        // Unchanged files are left as saved: the update then writes no file field.
        files: fileEditChanged(files) ? files : undefined,
        onUploading: (on) => setUpload(on ? "Uploading files…" : null),
        onProgress: (done, total) =>
          setUpload(uploadProgressLabel(done, total)),
      });
      clearLessonPlanDraft(draftKey);
      onSaved(values);
      navigate(`/dashboard/lesson-plans/${id}`, { replace: true });
    } catch (err) {
      setSaveError(
        err instanceof BlobBudgetError
          ? err.message
          : "The plan didn't save. Check your connection and try again; your typing is kept on this tab.",
      );
    } finally {
      setSaving(false);
      setUpload(null);
    }
  };

  return {
    errors,
    saving,
    upload,
    saveError,
    save,
    clearError: () => setSaveError(null),
  };
}

/**
 * The unsaved typing kept on this tab: offered back once the starting values are known (when it differs from them),
 * kept while the form differs from what was saved, and restored or discarded at the person's choice.
 */
function useTabDraft(
  key: string,
  baseline: PlanFormValues | null,
  values: PlanFormValues,
  setValues: (values: PlanFormValues) => void,
) {
  const [pending, setPending] = useState<LessonPlanDraft | null>(null);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (!baseline || checked) return;
    setChecked(true);
    const saved = readLessonPlanDraft(key);
    if (saved && formsDiffer(saved.values, baseline)) setPending(saved);
  }, [baseline, checked, key]);

  const dirty = !!baseline && formsDiffer(values, baseline);
  useEffect(() => {
    if (dirty) writeLessonPlanDraft(key, values);
  }, [dirty, key, values]);

  return {
    dirty,
    pending,
    restore: () => {
      // A draft from before a field existed gains it, blank.
      if (pending) setValues(withFormDefaults(pending.values));
      setPending(null);
    },
    discard: () => {
      clearLessonPlanDraft(key);
      setPending(null);
    },
  };
}

type LessonPlanRecord = ReturnType<typeof useLessonPlan>;

/**
 * The plan's timetable slots and warnings, and the names saved with it: the subject, classes and term names, the
 * template version, and each slot's label (a slot no longer in the timetable keeps the label the plan saved).
 */
function usePlanNames(
  values: PlanFormValues,
  options: ReturnType<typeof useScopeOptions>,
  plan: LessonPlanRecord["plan"],
  templateVersion: number,
) {
  const term = options.terms.find((t) => t.id === values.termId);
  const saved = savedSlotLabels(plan);
  const timing = usePlanTiming(
    values,
    { start: term?.startDate, end: term?.endDate },
    saved,
    options.classes,
  );
  const names = {
    ...namesFor(
      values,
      options,
      plan,
      savedTemplateVersion(plan?.templateVersion, templateVersion),
    ),
    slotLabels: { ...saved, ...timing.slotLabels },
  };
  return { timing, names };
}

/** The slot labels a saved plan holds, by slot id. */
const savedSlotLabels = (plan: LessonPlanRecord["plan"]) =>
  Object.fromEntries(
    (plan?.slotIds ?? []).map((id, i) => [id, plan?.slotLabels?.[i] ?? ""]),
  );

/**
 * The values to start from: the saved plan's once loaded; for a copy, the source plan's with no dates; blank for a
 * new plan (or a copy whose source can't be read); null while still loading.
 */
function startingValues(
  mode: EditorMode,
  { loading, plan, body }: LessonPlanRecord,
): PlanFormValues | null {
  if (mode === "new") return emptyPlanForm();
  if (loading) return null;
  if (!plan) return mode === "copy" ? emptyPlanForm() : null;
  return mode === "copy"
    ? duplicateFormFrom(plan, body)
    : planFormFrom(plan, body);
}

/**
 * A copy keeps only the subject and classes this person may plan for, checked once their choices have loaded (a subject
 * they plan for but teach no class of keeps no classes); the result becomes the starting point, so the copy isn't
 * counted as unsaved typing.
 */
function useKeepOfferedScope(
  copying: boolean,
  baseline: PlanFormValues | null,
  options: ReturnType<typeof useScopeOptions>,
  restart: (values: PlanFormValues) => void,
) {
  const done = useRef(false);
  useEffect(() => {
    // The choices are final once loaded: the classes come from the copy's subject, which the values still hold.
    if (!copying || done.current || !baseline || options.loading) return;
    done.current = true;
    const kept = keepOfferedScope(baseline, options.subjects, options.classes);
    if (kept !== baseline) restart(kept);
  }, [copying, baseline, options, restart]);
}

/**
 * A new plan starts on the current term (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL10, TL20), once the terms have loaded
 * and only while nothing has been typed; the result becomes the starting point, so it isn't counted as unsaved typing.
 */
function useStartOnCurrentTerm(
  isNew: boolean,
  baseline: PlanFormValues | null,
  values: PlanFormValues,
  options: ReturnType<typeof useScopeOptions>,
  restart: (values: PlanFormValues) => void,
) {
  const { currentTermId } = useCurrentTerm();
  const done = useRef(false);
  useEffect(() => {
    if (!isNew || done.current || !baseline || baseline.termId) return;
    if (formsDiffer(values, baseline)) {
      done.current = true;
      return;
    }
    if (!options.terms.some((t) => t.id === currentTermId)) return;
    done.current = true;
    restart({ ...baseline, termId: currentTermId });
  }, [isNew, baseline, values, options.terms, currentTermId, restart]);
}

/** The subject, classes and term of the plan being edited, kept listed while its own term is chosen (TL12). */
function useSavedScope(
  mode: EditorMode,
  plan: LessonPlanRecord["plan"],
): SavedScope | null {
  return useMemo(() => {
    if (mode !== "edit" || !plan) return null;
    const { subjectId, classIds, termId } = plan;
    return { subjectId, classIds, termId };
  }, [mode, plan]);
}

type EditorMode = "edit" | "copy" | "new";

/** Which kind of editing this is: an existing plan, a copy of another (`?from=`), or a blank new plan. */
function editorMode(planId: string | undefined, fromId: string | undefined) {
  if (planId)
    return {
      mode: "edit" as EditorMode,
      readId: planId,
      copiedFrom: undefined,
    };
  if (fromId)
    return { mode: "copy" as EditorMode, readId: fromId, copiedFrom: fromId };
  return {
    mode: "new" as EditorMode,
    readId: undefined,
    copiedFrom: undefined,
  };
}

/**
 * The form's starting point (the baseline unsaved changes are measured from) and its values: set once the plan or the
 * copy's source has loaded, and for a copy, narrowed to the subject and classes this person may plan for.
 */
function useEditorValues(mode: EditorMode, record: LessonPlanRecord) {
  const [baseline, setBaseline] = useState<PlanFormValues | null>(
    mode === "new" ? emptyPlanForm() : null,
  );
  const [values, setValues] = useState<PlanFormValues>(emptyPlanForm());
  useEffect(() => {
    const start = baseline ? null : startingValues(mode, record);
    if (!start) return;
    setBaseline(start);
    setValues(start);
  }, [baseline, mode, record]);
  const saved = useSavedScope(mode, record.plan);
  const options = useScopeOptions(values.subjectId, values.termId, saved);
  const restart = useRef((v: PlanFormValues) => {
    setBaseline(v);
    setValues(v);
  }).current;
  useKeepOfferedScope(mode === "copy", baseline, options, restart);
  useStartOnCurrentTerm(mode === "new", baseline, values, options, restart);
  return { baseline, setBaseline, values, setValues, options };
}

/**
 * The lesson plan editor's state (LESSON_PLANS_FEATURE_SPEC.md section 11.4): the values, their checks, the unsaved
 * typing kept in the tab, and saving (as a draft, or moving the plan on to Submitted or Ready). With `fromId` and no
 * `planId`, a new plan starts as a copy of that one (section 7.6).
 */
export function useLessonPlanEditor(
  planId: string | undefined,
  fromId?: string,
) {
  const auth = useAuth();
  const { mode, readId, copiedFrom } = editorMode(planId, fromId || undefined);
  const editing = mode === "edit";
  // A new plan has nothing to read (useLessonPlan reads nothing without an id); a copy reads its source once.
  const record = useLessonPlan(readId);
  const plan = editing ? record.plan : null;
  const actor = planActorFrom(auth);
  const draftKey = lessonPlanDraftKey(
    auth.user?.uid ?? "",
    planId ?? null,
    copiedFrom,
  );
  const { template, loading: templateLoading } = useLessonPlanTemplate();
  const { baseline, setBaseline, values, setValues, options } = useEditorValues(
    mode,
    record,
  );

  const draft = useTabDraft(draftKey, baseline, values, setValues);
  const files = usePlanFiles(plan?.attachments, !!baseline);
  const { timing, names } = usePlanNames(
    values,
    options,
    plan,
    template.version,
  );
  const firstDate = cleanDates(values.lessonDates)[0] ?? "";
  const week = lessonPlanWeek(firstDate, names.termStartDate);
  const allowed = editing ? mayEdit(plan, auth) : !!actor;

  const saver = usePlanSaver(actor, planId, copiedFrom, draftKey, (saved) =>
    setBaseline(saved),
  );
  const set = (patch: Partial<PlanFormValues>) => {
    // A term change unticks classes outside it and clears a subject it no longer offers (TL20).
    setValues((v) =>
      "termId" in patch
        ? options.fitTerm({ ...v, ...patch })
        : { ...v, ...patch },
    );
    saver.clearError();
  };

  const save = (next: "submitted" | "ready" | null) =>
    saver.save(values, names, next, files.edit);

  return {
    editing,
    copying: mode === "copy",
    // Ready once the plan has loaded (the baseline is set then) and the template is known, so a save records the
    // school's current template version.
    loading: !baseline || templateLoading,
    missing: editing && !record.loading && !plan,
    allowed,
    plan,
    template,
    values,
    errors: saver.errors,
    set,
    dirty: draft.dirty || files.changed,
    options,
    files,
    timing,
    week,
    saving: saver.saving,
    upload: saver.upload,
    saveError: saver.saveError,
    save,
    pendingDraft: draft.pending,
    restoreDraft: draft.restore,
    discardDraft: draft.discard,
  };
}
