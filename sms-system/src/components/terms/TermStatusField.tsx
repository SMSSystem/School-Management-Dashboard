import type { UseFormRegisterReturn } from "react-hook-form";

/**
 * The Edit term form's Status. A custom time block's term takes its status from its dates when it is saved
 * (termStatusFor, lib/blockDatesSave.ts), so for one the form says so in place of the choice.
 */
export function TermStatusField({
  followsDates,
  field,
  defaultValue,
  error,
}: {
  followsDates: boolean;
  field: UseFormRegisterReturn;
  defaultValue?: string;
  error?: string;
}) {
  if (followsDates)
    return (
      <p className="w-full text-xs text-gray-500 md:w-1/4 dark:text-gray-300">
        A time block's status follows its dates.
      </p>
    );
  return (
    <div className="flex flex-col gap-2 w-full md:w-1/4">
      <label
        htmlFor="term-status"
        className="text-xs text-gray-500 dark:text-gray-300"
      >
        Status
      </label>
      <select
        id="term-status"
        title="The term's status"
        className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm w-full dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
        {...field}
        defaultValue={defaultValue}
      >
        <option value="upcoming">Upcoming</option>
        <option value="active">Active</option>
        <option value="completed">Completed</option>
      </select>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
