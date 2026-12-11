import type { FieldErrors, UseFormRegister, UseFormSetValue } from "react-hook-form";
import InputField from "../../InputField";
import type { AssignmentFormValues } from "@/lib/assignmentFormLogic";
import TermSubjectClassTeacherFields from "../TermSubjectClassTeacherFields";
import { dueTimeOptions } from "@/lib/assignmentDates";
import { LABEL_CLS, SELECT_CLS } from "./styles";

const DUE_TIMES = dueTimeOptions();

// What the assignment is about: its title, term, subject, class, teacher (locked for a teacher), due date and due time.
// The due date is limited to the chosen term (SUBMISSION_FILES_SPEC.md S20); the time is Jamaica time (S21).
export function AssignmentScopeFields({
  register,
  errors,
  setValue,
  terms,
  subjects,
  classOptions,
  teacherOptions,
  isTeacherRole,
  lockedTeacherName,
  values,
  dueLimits,
}: {
  register: UseFormRegister<AssignmentFormValues>;
  errors: FieldErrors<AssignmentFormValues>;
  setValue: UseFormSetValue<AssignmentFormValues>;
  terms: { id: string; name: string }[];
  subjects: { id: string; name: string }[];
  classOptions: { id: string; name: string }[];
  teacherOptions: { id: string; name: string }[];
  isTeacherRole: boolean;
  lockedTeacherName: string;
  values: Partial<Record<"termId" | "subjectId" | "classId" | "teacherId", string | undefined>>;
  /** The chosen term's first and last days, for the date picker. */
  dueLimits: { min?: string; max?: string };
}) {
  return (
    <>
    <InputField
      label="Title"
      name="title"
      register={register}
      error={errors.title}
    />

    <TermSubjectClassTeacherFields
      form={{ register, setValue, errors, values }}
      options={{ terms, subjects, classes: classOptions, teachers: teacherOptions }}
      lockedTeacher={isTeacherRole ? lockedTeacherName : null}
    />

    <InputField
      label="Due Date"
      name="dueDate"
      type="date"
      register={register}
      error={errors.dueDate}
      inputProps={{ min: dueLimits.min, max: dueLimits.max }}
    />

    <div className="flex flex-col gap-2 w-full md:w-1/4">
      <label htmlFor="assignment-due-time" className={LABEL_CLS}>
        Due Time (Jamaica)
      </label>
      <select id="assignment-due-time" className={SELECT_CLS} {...register("dueTime")}>
        {DUE_TIMES.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </select>
      {errors.dueTime?.message && (
        <p className="text-xs text-red-400">{errors.dueTime.message.toString()}</p>
      )}
    </div>
    </>
  );
}
