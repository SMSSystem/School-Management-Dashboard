// The values the Result and Feedback Comment forms give their ScopePickers (components/forms/ScopePickers.tsx,
// LESSON_PLANS_FEATURE_SPEC.md clean-up C3). The form starts from the record being edited (useForm's defaultValues), and
// the pickers show the form's current values, so an edit shows its saved subject, student, class and term even when the
// lists arrive after it opened. Pure.

export const SCOPE_FIELDS = [
  "subjectId",
  "studentId",
  "classId",
  "termId",
] as const;

type ScopeField = (typeof SCOPE_FIELDS)[number];
export type ScopeValues = Partial<Record<ScopeField, string>>;

const text = (v: unknown): string | undefined =>
  typeof v === "string" && v !== "" ? v : undefined;

/** The four scope fields of the record being edited, as useForm's defaultValues (empty on create). */
export function scopeDefaults(
  data: Record<string, unknown> | undefined,
): Record<ScopeField, string> {
  return {
    subjectId: text(data?.subjectId) ?? "",
    studentId: text(data?.studentId) ?? "",
    classId: text(data?.classId) ?? "",
    termId: text(data?.termId) ?? "",
  };
}

/** watch(SCOPE_FIELDS)'s list, by field name. */
export function scopeValues(watched: readonly unknown[]): ScopeValues {
  const values: ScopeValues = {};
  SCOPE_FIELDS.forEach((name, i) => {
    const v = text(watched[i]);
    if (v) values[name] = v;
  });
  return values;
}
