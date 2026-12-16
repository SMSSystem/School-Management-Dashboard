import type { ReactNode } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import type { PickerOption } from "@/lib/pickerOptions";

/** The class strings of one look: the plain one most forms use, or the roomy one of the exam form. */
export type PickerLook = { box: string; label: string; select: string };

// One labelled select with a placeholder option and an error line: the block the Term, Subject, Class, Teacher and
// Student pickers repeat (TermSubjectClassTeacherFields, ScopePickers; LESSON_PLANS_FEATURE_SPEC.md clean-up C3). The
// label is always tied to the select (`htmlFor`/`id` = the field's name), so a screen reader reads the dropdown's name.
// The forms' dialogs open one at a time, so the ids are unique on the page. Given `value`, the select is controlled: it
// shows the form's value even when its options arrive after it was drawn (react-hook-form alone sets a select only once).
export default function PickerField({
  name,
  label,
  labelNote,
  placeholder,
  options,
  registration,
  value,
  onChange,
  error,
  look,
  disabled,
}: {
  name: string;
  label: string;
  /** Extra words after the label, such as a warning. */
  labelNote?: ReactNode;
  placeholder: string;
  options: readonly PickerOption[];
  /** The field's react-hook-form registration; leave it out for a select the form sets by hand. */
  registration?: UseFormRegisterReturn;
  value?: string;
  /** Replaces the registration's change handler, for a picker that also clears or fills other fields. */
  onChange?: (value: string) => void;
  error?: string;
  look: PickerLook;
  /** Shown but not changeable, such as an exam's class while it is in the Gradebook (PR EG-C2b). */
  disabled?: boolean;
}) {
  return (
    <div className={look.box}>
      <label htmlFor={name} className={look.label}>
        {label}
        {labelNote && <> {labelNote}</>}
      </label>
      <select
        id={name}
        className={`${look.select} disabled:cursor-not-allowed disabled:opacity-60`}
        {...registration}
        disabled={disabled}
        {...(value !== undefined ? { value } : {})}
        {...(onChange
          ? {
              onChange: (e: { target: { value: string } }) =>
                onChange(e.target.value),
            }
          : {})}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
