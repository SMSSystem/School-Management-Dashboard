import type { UseFormRegister } from "react-hook-form";
import type { AssignmentFormValues } from "@/lib/assignmentFormLogic";
import { NEW_SET } from "@/lib/assignmentGroupWork";
import type { GroupSetRecord } from "@/lib/groupSets/types";
import { LABEL_CLS, SELECT_CLS } from "./styles";

// Group assignment on the assignment form (GROUP_WORK_SPEC.md section 8, PR W2b1): the checkbox, the set for the
// assignment's class, subject and term (or a new one for this assignment only), and the default grade. Shown only
// while the switch is on (groupWorkFlag.ts). Locked once a group has handed in work.
export function AssignmentGroupFields({
  register,
  groupWork,
  groupSetId,
  gradebookAllowed,
  options,
  setsLoading,
  scopeChosen,
  locked,
  error,
}: {
  register: UseFormRegister<AssignmentFormValues>;
  groupWork: boolean;
  /** The chosen set: the picker shows it once its options load, as the rubric picker does. */
  groupSetId: string;
  /** False for a saved assignment outside the Gradebook: it can't become a group assignment. */
  gradebookAllowed: boolean;
  options: readonly GroupSetRecord[];
  setsLoading: boolean;
  scopeChosen: boolean;
  locked: boolean;
  error: string | undefined;
}) {
  const disabled = locked || !gradebookAllowed;
  return (
    <fieldset className="flex flex-col gap-3 w-full rounded-md border border-gray-200 dark:border-gray-700 p-3">
      <legend className={`${LABEL_CLS} px-1`}>Group work</legend>
      <label className="flex items-center gap-2 text-sm min-h-11">
        <input
          type="checkbox"
          className="h-5 w-5"
          disabled={disabled}
          {...register("groupWork")}
        />
        Group assignment
      </label>
      {!gradebookAllowed && (
        <p className="text-xs text-gray-500 dark:text-gray-300">
          Only an assignment in the Gradebook can be a group assignment.
        </p>
      )}
      {locked && (
        <p className="text-xs text-gray-500 dark:text-gray-300">
          A group has handed in work, so these can't change.
        </p>
      )}
      {groupWork && (
        <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-start">
          <div className="flex flex-col gap-2 w-full md:w-1/3">
            <label className={LABEL_CLS} htmlFor="groupSetId">
              Group set
            </label>
            <select
              id="groupSetId"
              className={SELECT_CLS}
              disabled={locked || !scopeChosen}
              {...register("groupSetId")}
              value={groupSetId}
            >
              <option value="">
                {!scopeChosen
                  ? "Select term, subject, and class first"
                  : setsLoading
                    ? "Loading sets…"
                    : "Select a set"}
              </option>
              {options.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.kind === "assignment"
                    ? `${s.name} (this assignment only)`
                    : s.name}
                </option>
              ))}
              {!options.some((s) => s.kind === "assignment") && (
                <option value={NEW_SET}>
                  New set for this assignment only
                </option>
              )}
            </select>
            {error && <p className="text-xs text-red-400">{error}</p>}
          </div>
          <fieldset
            className="flex flex-col gap-1 w-full md:w-1/3"
            disabled={locked}
          >
            <legend className={LABEL_CLS}>Default grade</legend>
            <label className="flex items-center gap-2 text-sm min-h-11">
              <input
                type="radio"
                value="shared"
                className="h-5 w-5"
                {...register("gradeMode")}
              />
              Shared: one grade for every member
            </label>
            <label className="flex items-center gap-2 text-sm min-h-11">
              <input
                type="radio"
                value="individual"
                className="h-5 w-5"
                {...register("gradeMode")}
              />
              Individual: a grade for each member
            </label>
          </fieldset>
        </div>
      )}
    </fieldset>
  );
}
