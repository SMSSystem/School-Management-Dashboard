import { useId } from "react";

type Named = { id: string; name: string };

const SELECT_CLS =
  "min-h-11 w-full rounded-md px-2 text-sm ring-[1.5px] ring-gray-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-gray-900 dark:text-gray-100 dark:ring-gray-600";

function Picker({
  label,
  value,
  options,
  placeholder,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly Named[];
  placeholder: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label
        htmlFor={id}
        className="text-xs font-medium text-gray-600 dark:text-gray-300"
      >
        {label}
      </label>
      <select
        id={id}
        className={SELECT_CLS}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </div>
  );
}

// The term, class and subject a set belongs to (GROUP_WORK_SPEC.md 7.1). A new term or class clears the subject.
export default function StudentGroupsFilters(p: {
  terms: readonly Named[];
  termId: string;
  setTermId: (id: string) => void;
  classOptions: readonly Named[];
  classId: string;
  setClassId: (id: string) => void;
  subjectOptions: readonly Named[];
  subjectId: string;
  setSubjectId: (id: string) => void;
}) {
  return (
    <div
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      id="tour-student-groups-filters"
    >
      <Picker
        label="Term"
        value={p.termId}
        options={p.terms}
        placeholder="Select term"
        onChange={(id) => {
          p.setTermId(id);
          p.setClassId("");
          p.setSubjectId("");
        }}
      />
      <Picker
        label="Class"
        value={p.classId}
        options={p.classOptions}
        placeholder="Select class"
        disabled={!p.termId}
        onChange={(id) => {
          p.setClassId(id);
          p.setSubjectId("");
        }}
      />
      <Picker
        label="Subject"
        value={p.subjectId}
        options={p.subjectOptions}
        placeholder="Select subject"
        disabled={!p.classId}
        onChange={p.setSubjectId}
      />
    </div>
  );
}
