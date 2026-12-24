// Why a time block's new dates can't be saved (SESSION_CHANGES_SPEC.md 6.1): a register, or later a session change,
// outside them. Shown by Edit dates and by the Terms list's Edit in custom mode; the admin changes the dates to go on.
export function BlockDatesRefusals({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <div
      role="alert"
      className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300"
    >
      <p className="font-medium">These dates can't be saved:</p>
      <ul className="mt-1 list-disc pl-4">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
