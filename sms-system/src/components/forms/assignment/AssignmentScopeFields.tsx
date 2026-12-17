import type { FieldErrors, UseFormRegister, UseFormSetValue } from "react-hook-form";
import InputField from "../../InputField";
import type { AssignmentFormValues } from "@/lib/assignmentFormLogic";
import TermSubjectClassTeacherFields from "../TermSubjectClassTeacherFields";
import { defaultCloseDate, dueTimeOptions, lateCloseWarning } from "@/lib/assignmentDates";
import { formatDueDate } from "@/lib/assignmentDetailLogic";
import { isIsoDateString } from "@/lib/isoDate";
import { LABEL_CLS, SELECT_CLS } from "./styles";

const DUE_TIMES = dueTimeOptions();

// What the assignment is about: its title, term, subject, class, teacher (locked for a teacher), due date, due time and
// closing date. The due date is limited to the chosen term (SUBMISSION_FILES_SPEC.md S20); the time is Jamaica time
// (S21); the closing date runs from the due day to the term's end, with the default shown when it is blank (S23, S29).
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
  closing,
  lockPlace = false,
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
  /** The due date and closing date chosen, and the chosen term's last day, for the closing date's limits and notes. */
  closing: { dueDate?: string; closeOn?: string; termEndDate?: string };
  /** A saved group assignment keeps its term, subject and class: its group set belongs to them (PR W2b1). */
  lockPlace?: boolean;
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
      lockPlace={lockPlace}
    />
    {lockPlace && (
      <p role="note" className="w-full text-xs text-amber-700 dark:text-amber-300">
        A group assignment keeps its class, subject and term. Turn off Group assignment and save to change them.
      </p>
    )}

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

    <CloseDateField register={register} closing={closing} />
    </>
  );
}

// "Submissions close on" (S23): optional, from the due day to the term's last day. Blank means the default (S29),
// which the hint names; a date later than the default gets the S37 warning in words, not colour alone.
function CloseDateField({
  register,
  closing,
}: {
  register: UseFormRegister<AssignmentFormValues>;
  closing: { dueDate?: string; closeOn?: string; termEndDate?: string };
}) {
  const { dueDate, closeOn, termEndDate } = closing;
  const known = isIsoDateString(dueDate) && isIsoDateString(termEndDate) && dueDate <= termEndDate;
  const fallback = known ? defaultCloseDate(dueDate, termEndDate) : undefined;
  const warn = known && lateCloseWarning(dueDate, closeOn, termEndDate);
  return (
    <div className="flex flex-col gap-2 w-full md:w-1/4">
      <label htmlFor="assignment-close-on" className={LABEL_CLS}>
        Submissions close on (optional)
      </label>
      <input
        id="assignment-close-on"
        type="date"
        aria-describedby="assignment-close-on-hint"
        className={SELECT_CLS}
        min={isIsoDateString(dueDate) ? dueDate : undefined}
        max={isIsoDateString(termEndDate) ? termEndDate : undefined}
        {...register("submissionsCloseOn")}
      />
      <p id="assignment-close-on-hint" className="text-xs text-gray-600 dark:text-gray-300">
        {fallback
          ? `Leave blank to close on ${formatDueDate(fallback)} at 11:59 pm Jamaica time.`
          : "Leave blank to close 3 days before the term ends."}
      </p>
      {warn && (
        <p role="status" className="text-xs text-amber-700 dark:text-amber-300">
          Work handed in after {formatDueDate(fallback)} may be removed at term end before you can grade it.
        </p>
      )}
    </div>
  );
}
