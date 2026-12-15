// A scrollable checkbox list of named records (classes, subjects, students), for a form that lets the person pick
// several (a subject's classes, a lesson note's classes and subjects). The parent owns the selection. The list is
// `items`, not `classes`, since it holds any named record (GROUP_WORK_SPEC.md section 14).
export default function NameCheckList({
  items,
  selectedIds,
  onToggle,
  emptyText = "No classes found.",
  label,
}: {
  items: { id: string; name: string }[];
  selectedIds: readonly string[];
  onToggle: (id: string, name: string) => void;
  emptyText?: string;
  // Names the list for assistive technology (and for the end-to-end specs): a group with this label.
  label?: string;
}) {
  return (
    <div
      role={label ? "group" : undefined}
      aria-label={label}
      className="ring-[1.5px] ring-gray-300 rounded-md p-2 max-h-40 overflow-y-auto dark:ring-gray-600 dark:bg-gray-900"
    >
      {items.length === 0 ? (
        <p className="text-xs text-gray-600 dark:text-gray-300">{emptyText}</p>
      ) : (
        items.map((item) => (
          <label key={item.id} className="flex items-center gap-2 text-sm py-1 cursor-pointer">
            <input
              type="checkbox"
              checked={selectedIds.includes(item.id)}
              onChange={() => onToggle(item.id, item.name)}
            />
            {item.name}
          </label>
        ))
      )}
    </div>
  );
}
