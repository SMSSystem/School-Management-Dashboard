// The option lists the forms' pickers show (components/forms/PickerField.tsx, LESSON_PLANS_FEATURE_SPEC.md clean-up C3):
// one shape for every select, built here once instead of in each picker, and the two small helpers every picker needs.

import type { FieldErrors, FieldValues, Path, UseFormSetValue } from "react-hook-form";

export type PickerOption = { value: string; label: string };

/** Terms, subjects, classes and teachers: `{id, name}` records as options, in the order given. */
export const namedOptions = (
  list: readonly { id: string; name: string }[],
): PickerOption[] => list.map(({ id, name }) => ({ value: id, label: name }));

/** Students: `{uid, name}` records as options, in the order given. */
export const studentOptions = (
  list: readonly { uid: string; name: string }[],
): PickerOption[] => list.map(({ uid, name }) => ({ value: uid, label: name }));

/** Sets a picker's field by name, and reads a field's error message, for a form of any shape. */
export function pickerFormHelpers<T extends FieldValues>(setValue: UseFormSetValue<T>, errors: FieldErrors<T>) {
  return {
    set: (name: string, value: string) => setValue(name as Path<T>, value as never),
    errorOf: (name: string): string | undefined =>
      (errors[name as keyof typeof errors] as { message?: unknown } | undefined)?.message?.toString(),
  };
}
