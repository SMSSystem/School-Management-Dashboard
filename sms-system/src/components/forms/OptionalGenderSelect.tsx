import type { UseFormRegisterReturn } from "react-hook-form";

// The optional Gender select on the teacher and parent edit forms (lib/optionalGender.ts). Its label is tied to
// the select, and the blank choice reads "Not recorded", which is what the lists show for it.
export default function OptionalGenderSelect({
  id,
  registration,
  error,
}: {
  id: string;
  registration: UseFormRegisterReturn;
  error?: string;
}) {
  return (
    <div className="flex flex-col gap-2 w-full md:w-1/4">
      <label htmlFor={id} className="text-xs text-gray-500 dark:text-gray-300">
        Gender (optional)
      </label>
      <select
        id={id}
        aria-invalid={Boolean(error)}
        className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm w-full dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
        {...registration}
      >
        <option value="">Not recorded</option>
        <option value="Male">Male</option>
        <option value="Female">Female</option>
      </select>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
