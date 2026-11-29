import type { PlanFormValues } from "./lessonPlanForm";
import {
  readSessionJson,
  removeSessionItem,
  writeSessionJson,
} from "./offline/tabStorage";
import { removeStorageKeysByPrefix } from "./storagePrefixScan";

// The lesson plan editor's unsaved typing, kept in this tab (LESSON_PLANS_FEATURE_SPEC.md L10): an offline lock or a
// reload unmounts the editor, and this lets it offer the text back. sessionStorage only, so it never outlives the tab, and
// sessionPurge.ts clears every one at sign-out. It holds teaching content, never student data
// (docs/compliance/LEGAL_AND_PRIVACY_COMPLIANCE.md section 3.4). Never throws.

const PREFIX = "lesson_plan_draft:";

/** The draft's key: per person, per plan ("new" for a plan not saved yet). */
/** The tab draft's key: per person, and per plan being edited, copy of a plan (`copy-{sourceId}`), or new plan. */
export const lessonPlanDraftKey = (
  uid: string,
  planId: string | null,
  copyOf?: string,
) => `${PREFIX}${uid}:${planId ?? (copyOf ? `copy-${copyOf}` : "new")}`;

export type LessonPlanDraft = { savedAt: number; values: PlanFormValues };

export function readLessonPlanDraft(key: string): LessonPlanDraft | null {
  const raw = readSessionJson(key) as Partial<LessonPlanDraft> | null;
  if (
    !raw ||
    typeof raw.savedAt !== "number" ||
    typeof raw.values !== "object" ||
    raw.values === null
  )
    return null;
  return raw as LessonPlanDraft;
}

export const writeLessonPlanDraft = (
  key: string,
  values: PlanFormValues,
  now = Date.now(),
) => writeSessionJson(key, { savedAt: now, values } satisfies LessonPlanDraft);

export const clearLessonPlanDraft = (key: string) => removeSessionItem(key);

/** Removes every lesson plan draft in this tab (at sign-out). Never throws. */
export function clearAllLessonPlanDrafts(): void {
  try {
    removeStorageKeysByPrefix(sessionStorage, PREFIX);
  } catch {
    // A blocked storage holds nothing of ours.
  }
}
