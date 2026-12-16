import type { FieldErrors, FieldValues, Path, UseFormRegister, UseFormSetValue } from "react-hook-form";
import { LABEL_CLS, SELECT_CLS } from "./assignment/styles";
import { ROOMY_FIELD_CLS, ROOMY_INPUT_CLS, ROOMY_LABEL_CLS, type FieldVariant } from "./exam/examFormStyles";
import PickerField, { type PickerLook } from "./PickerField";
import { namedOptions, pickerFormHelpers } from "@/lib/pickerOptions";

type Named = { id: string; name: string };
type ScopeValues = Partial<Record<"termId" | "subjectId" | "classId" | "teacherId", string | undefined>>;

const PLAIN_LOOK: PickerLook = { box: "flex flex-col gap-2 w-full md:w-1/4", label: LABEL_CLS, select: SELECT_CLS };
const ROOMY_LOOK: PickerLook = { box: ROOMY_FIELD_CLS, label: ROOMY_LABEL_CLS, select: ROOMY_INPUT_CLS };
const LOCKED_PLAIN_CLS =
  "ring-[1.5px] ring-gray-200 p-2 rounded-md text-sm w-full bg-gray-100 text-gray-500 dark:ring-gray-700 dark:bg-gray-800 dark:text-gray-400";

type Props<T extends FieldValues> = {
  form: {
    register: UseFormRegister<T>;
    setValue: UseFormSetValue<T>;
    errors: FieldErrors<T>;
    /**
     * The form's current values (its watch()). Each select shows its value from these, so a value set before its option
     * list loaded still shows once the list arrives; react-hook-form alone sets a select only once, when it registers.
     */
    values?: ScopeValues;
  };
  options: {
    terms: readonly Named[];
    subjects: readonly Named[];
    /** The classes offered for the chosen subject (classOptionsFor in lib/assignmentFormLogic.ts). */
    classes: readonly Named[];
    /** The chosen subject's teachers (teacherOptionsFor in lib/assignmentFormLogic.ts). */
    teachers: readonly Named[];
  };
  /** A teacher signed in: their name, shown locked, and the teacher is not cleared when the subject changes. Otherwise null. */
  lockedTeacher: string | null;
  /** Term, Subject and Class shown but not changeable (an online exam in the Gradebook, PR EG-C2b). */
  lockPlace?: boolean;
  /** "roomy" is the look of the Edit Student Details form (the exam form); the default is the assignment form's. */
  variant?: FieldVariant;
};

// The Term, Subject, Class and Teacher fields that the Add/Edit Exam form and the Add/Edit Assignment form share. Choosing a
// subject clears the class, and the teacher too unless a teacher is the one signed in. The forms keep their own schemas,
// option lists, submit handlers and the fields around these (the assignment's title and due date, the exam's date, time,
// duration and room). Each field is a PickerField, so its label names it for screen readers in both looks.
export default function TermSubjectClassTeacherFields<T extends FieldValues>({
  form,
  options,
  lockedTeacher,
  lockPlace = false,
  variant = "default",
}: Props<T>) {
  const { register, setValue, errors, values } = form;
  const look = variant === "roomy" ? ROOMY_LOOK : PLAIN_LOOK;
  const { set, errorOf } = pickerFormHelpers(setValue, errors);
  const field = (name: keyof ScopeValues) => ({
    name,
    registration: register(name as Path<T>),
    value: values ? (values[name] ?? "") : undefined,
    error: errorOf(name),
    look,
    disabled: lockPlace && name !== "teacherId",
  });

  return (
    <>
      <PickerField {...field("termId")} label="Term" placeholder="Select a term" options={namedOptions(options.terms)} />
      <PickerField
        {...field("subjectId")}
        label="Subject"
        placeholder="Select a subject"
        options={namedOptions(options.subjects)}
        onChange={(value) => {
          set("subjectId", value);
          set("classId", "");
          if (lockedTeacher === null) set("teacherId", "");
        }}
      />
      <PickerField {...field("classId")} label="Class" placeholder="Select a class" options={namedOptions(options.classes)} />
      {lockedTeacher === null ? (
        <PickerField
          {...field("teacherId")}
          label="Teacher"
          placeholder="Select a teacher"
          options={namedOptions(options.teachers)}
        />
      ) : (
        <div className={look.box}>
          <label htmlFor="teacherId" className={look.label}>
            Teacher
          </label>
          <input
            id="teacherId"
            value={lockedTeacher}
            disabled
            readOnly
            className={variant === "roomy" ? ROOMY_INPUT_CLS : LOCKED_PLAIN_CLS}
          />
          {errorOf("teacherId") && <p className="text-xs text-red-400">{errorOf("teacherId")}</p>}
        </div>
      )}
    </>
  );
}
