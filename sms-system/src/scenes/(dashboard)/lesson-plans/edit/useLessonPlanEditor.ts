import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useLessonPlan } from "@/hooks/useLessonPlan";
import { useInstitutionSubjects } from "@/hooks/useInstitutionSubjects";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import {
  classOptionsFor,
  classesTaughtBy,
  subjectsTaughtBy,
} from "@/lib/teacherScope";
import {
  cleanDates,
  emptyPlanForm,
  formsDiffer,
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

type Named = { id: string; name: string };
const isTeacherRole = (role: string | null) =>
  role === "regular_teacher" || role === "senior_teacher";

/** The subjects and classes this person may plan for: a teacher's own, or all of the school's for an admin. */
function useScopeOptions(subjectId: string) {
  const { role, user } = useAuth();
  const subjectsQuery = useInstitutionSubjects();
  const classesQuery = useInstitutionClasses();
  const termsQuery = useInstitutionTerms();
  const uid = user?.uid ?? "";
  return useMemo(() => {
    const all = subjectsQuery.data ?? [];
    const subjects = isTeacherRole(role) ? subjectsTaughtBy(all, uid) : all;
    const allClasses = (classesQuery.data ?? []) as Named[];
    const taught = isTeacherRole(role)
      ? classesTaughtBy(allClasses, all, uid)
      : allClasses;
    // No classes until a subject is chosen: the list is the classes that take that subject.
    const subject = all.find((s) => s.id === subjectId);
    const classes = subject ? classOptionsFor(subject, taught) : [];
    const terms = termsQuery.data ?? [];
    return {
      subjects: subjects as Named[],
      classes,
      terms,
      loading: subjectsQuery.isLoading || termsQuery.isLoading,
    };
  }, [
    subjectsQuery.data,
    subjectsQuery.isLoading,
    classesQuery.data,
    termsQuery.data,
    termsQuery.isLoading,
    role,
    uid,
    subjectId,
  ]);
}

/** The names saved with the plan: from the lists loaded, or the plan's own when a list no longer holds the record. */
function namesFor(
  values: PlanFormValues,
  options: ReturnType<typeof useScopeOptions>,
  saved: {
    subjectName?: string;
    classIds?: string[];
    classNames?: string[];
    termName?: string;
  } | null,
): PlanNames {
  const term = options.terms.find((t) => t.id === values.termId);
  const classNames: Record<string, string> = {};
  saved?.classIds?.forEach(
    (id, i) => (classNames[id] = saved.classNames?.[i] ?? id),
  );
  for (const c of options.classes) classNames[c.id] = c.name;
  return {
    subjectName:
      options.subjects.find((s) => s.id === values.subjectId)?.name ??
      saved?.subjectName ??
      "",
    classNames,
    termName: term?.name ?? saved?.termName ?? "",
    termStartDate: term?.startDate,
  };
}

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
  draftKey: string,
  onSaved: (values: PlanFormValues) => void,
) {
  const navigate = useNavigate();
  const [errors, setErrors] = useState<PlanFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const save = async (
    values: PlanFormValues,
    names: PlanNames,
    next: "submitted" | "ready" | null,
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
      const id = await saveLessonPlan(actor, planId, values, names, next);
      clearLessonPlanDraft(draftKey);
      onSaved(values);
      navigate(`/dashboard/lesson-plans/${id}`, { replace: true });
    } catch {
      setSaveError(
        "The plan didn't save. Check your connection and try again; your typing is kept on this tab.",
      );
    } finally {
      setSaving(false);
    }
  };

  return {
    errors,
    saving,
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
      if (pending) setValues(pending.values);
      setPending(null);
    },
    discard: () => {
      clearLessonPlanDraft(key);
      setPending(null);
    },
  };
}

type LessonPlanRecord = ReturnType<typeof useLessonPlan>;

/** The values to start from: the saved plan's once loaded, blank for a new plan, or null while still loading. */
function startingValues(
  editing: boolean,
  loading: boolean,
  plan: LessonPlanRecord["plan"],
  body: LessonPlanRecord["body"],
): PlanFormValues | null {
  if (!editing) return emptyPlanForm();
  if (loading || !plan) return null;
  return planFormFrom(plan, body);
}

/**
 * The lesson plan editor's state (LESSON_PLANS_FEATURE_SPEC.md section 11.4): the values, their checks, the unsaved
 * typing kept in the tab, and saving (as a draft, or moving the plan on to Submitted or Ready).
 */
export function useLessonPlanEditor(planId: string | undefined) {
  const auth = useAuth();
  const editing = !!planId;
  // A new plan has nothing to read (useLessonPlan reads nothing without an id).
  const record = useLessonPlan(planId);
  const { loading: recordLoading, plan, body } = record;
  const actor = planActorFrom(auth);
  const draftKey = lessonPlanDraftKey(auth.user?.uid ?? "", planId ?? null);

  const [baseline, setBaseline] = useState<PlanFormValues | null>(
    editing ? null : emptyPlanForm(),
  );
  const [values, setValues] = useState<PlanFormValues>(emptyPlanForm());

  // The starting values once the plan has loaded (or at once for a new plan), and any unsaved typing to offer back.
  useEffect(() => {
    const start = baseline
      ? null
      : startingValues(editing, recordLoading, plan, body);
    if (!start) return;
    setBaseline(start);
    setValues(start);
  }, [baseline, editing, recordLoading, plan, body]);

  const draft = useTabDraft(draftKey, baseline, values, setValues);

  const options = useScopeOptions(values.subjectId);
  const names = namesFor(values, options, plan);
  const firstDate = cleanDates(values.lessonDates)[0] ?? "";
  const week = lessonPlanWeek(firstDate, names.termStartDate);
  const allowed = editing ? mayEdit(plan, auth) : !!actor;

  const saver = usePlanSaver(actor, planId, draftKey, (saved) =>
    setBaseline(saved),
  );
  const set = (patch: Partial<PlanFormValues>) => {
    setValues((v) => ({ ...v, ...patch }));
    saver.clearError();
  };

  const save = (next: "submitted" | "ready" | null) =>
    saver.save(values, names, next);

  return {
    editing,
    // The baseline is set once the plan has loaded, so it alone says whether the form is ready.
    loading: !baseline,
    missing: editing && !recordLoading && !plan,
    allowed,
    plan,
    values,
    errors: saver.errors,
    set,
    dirty: draft.dirty,
    options,
    week,
    saving: saver.saving,
    saveError: saver.saveError,
    save,
    pendingDraft: draft.pending,
    restoreDraft: draft.restore,
    discardDraft: draft.discard,
  };
}
