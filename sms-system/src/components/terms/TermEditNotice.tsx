// What a term's new dates do to its assignments, shown before the admin confirms (SUBMISSION_FILES_SPEC.md S24).
export function TermEditNotice({ lines }: { lines: string[] }) {
  return (
    <div
      role="alert"
      className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200"
    >
      <p className="font-semibold">These assignments are affected by the new dates:</p>
      <ul className="mt-1 list-disc pl-5">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="mt-2">Press Confirm and save to go ahead, or change the dates.</p>
    </div>
  );
}
