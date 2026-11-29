import { useMemo } from "react";
import type { FieldErrors, FieldValues, Path, UseFormRegister, UseFormSetValue } from "react-hook-form";
import { sortByName, sortByNameNatural } from "@/lib/sortByName";
import { namedOptions, pickerFormHelpers, studentOptions as studentPickerOptions } from "@/lib/pickerOptions";
import PickerField, { type PickerLook } from "./PickerField";

type Named = { id: string; name: string };
type StudentOption = { uid: string; name: string; classId?: string };
type ScopeValues = Partial<Record<"subjectId" | "studentId" | "classId" | "termId", string | undefined>>;

const LOOK: PickerLook = {
  box: "flex flex-col gap-2 w-full md:w-1/4",
  label: "text-xs text-gray-500 dark:text-gray-300",
  select:
    "ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm w-full dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100",
};

type Props<T extends FieldValues> = {
  form: {
    register: UseFormRegister<T>;
    setValue: UseFormSetValue<T>;
    errors: FieldErrors<T>;
    /**
     * The form's current values (its watch()), which start from the record being edited (useForm's defaultValues). Each
     * select shows its value from these, so an edit shows its saved subject, student and term even when the lists
     * arrive after the form opened.
     */
    values: ScopeValues;
  };
  options: {
    subjects: readonly Named[];
    terms: readonly Named[];
    classes: readonly Named[];
    /** Every student of the institution, to look a chosen one up. */
    students: readonly StudentOption[];
    /** The students the chosen subject applies to (all of them for an institution-wide subject). */
    studentOptions: readonly StudentOption[];
  };
  /** True when the chosen student has no home class, so the class has to be picked by hand. */
  studentHasNoClass: boolean;
  /** The subject was changed; the form keeps the whole subject to filter the student list. */
  onSubjectChange: (subjectId: string) => void;
  /** A student was chosen (true: they have a home class) or the choice was reset (false). */
  onStudentChosen: (hasClass: boolean) => void;
};

// The Subject, Student, (class) and Term pickers that the Add/Edit Result and Add/Edit Feedback Comment forms share.
// Picking a student fills the hidden classId with their home class; a student with none shows a class picker. Picking a
// subject clears the student and class. The two forms keep their own schema, submit and audit entry; they pass in what
// they loaded and their current values, and read the choice back from react-hook-form. Each picker is a PickerField, so
// its label names it for screen readers.
export default function ScopePickers<T extends FieldValues>({
  form,
  options,
  studentHasNoClass,
  onSubjectChange,
  onStudentChosen,
}: Props<T>) {
  const { register, setValue, errors, values } = form;
  // Options in alphabetical order whatever order they were loaded in: people plainly, subjects and classes naturally
  // ("Grade 2" before "Grade 10").
  const subjectChoices = useMemo(
    () => namedOptions(sortByNameNatural([...options.subjects], (s) => s.name)),
    [options.subjects],
  );
  const studentChoices = useMemo(
    () => studentPickerOptions(sortByName([...options.studentOptions], (s) => s.name)),
    [options.studentOptions],
  );
  const classChoices = useMemo(
    () => namedOptions(sortByNameNatural([...options.classes], (c) => c.name)),
    [options.classes],
  );

  const { set, errorOf } = pickerFormHelpers(setValue, errors);
  const shown = (name: keyof ScopeValues) => values[name] ?? "";

  return (
    <>
      <PickerField
        name="subjectId"
        label="Subject"
        placeholder="Select a subject"
        options={subjectChoices}
        registration={register("subjectId" as Path<T>)}
        value={shown("subjectId")}
        onChange={(value) => {
          set("subjectId", value);
          onSubjectChange(value);
          set("studentId", "");
          set("classId", "");
          onStudentChosen(true); // no student is chosen any more, so there is nothing to warn about
        }}
        error={errorOf("subjectId")}
        look={LOOK}
      />

      <PickerField
        name="studentId"
        label="Student"
        placeholder="Select a student"
        options={studentChoices}
        registration={register("studentId" as Path<T>)}
        value={shown("studentId")}
        onChange={(value) => {
          set("studentId", value);
          const student = options.students.find((s) => s.uid === value);
          if (student) {
            if (student.classId) {
              set("classId", student.classId);
              onStudentChosen(true);
            } else {
              set("classId", "");
              onStudentChosen(false);
            }
          }
        }}
        error={errorOf("studentId")}
        look={LOOK}
      />

      {/* classId — hidden, filled from the chosen student */}
      <input type="hidden" {...register("classId" as Path<T>)} value={shown("classId")} />
      {studentHasNoClass && (
        <PickerField
          name="manualClassId"
          label="Class"
          labelNote={<span className="text-orange-400">(student has no assigned class — select manually)</span>}
          placeholder="Select a class"
          options={classChoices}
          value={shown("classId")}
          onChange={(value) => set("classId", value)}
          error={errorOf("classId")}
          look={LOOK}
        />
      )}

      <PickerField
        name="termId"
        label="Term"
        placeholder="Select a term"
        options={namedOptions(options.terms)}
        registration={register("termId" as Path<T>)}
        value={shown("termId")}
        error={errorOf("termId")}
        look={LOOK}
      />
    </>
  );
}
