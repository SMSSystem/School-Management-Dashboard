import { datesDiffer, shortRange, type DateRange } from "@/lib/blockDates";

// The teacher's line above the subject register while the time block's year and term dates disagree
// (SESSION_CHANGES_SPEC.md 6.2, SC12): an institution admin fixes them on the Academic Calendar; the register already
// follows the term's dates, so the teacher only needs to know which.
export function BlockDatesNote({
  role,
  isCustomMode,
  year,
  term,
}: {
  role: string | null | undefined;
  isCustomMode: boolean;
  year: DateRange | null;
  term: DateRange | null;
}) {
  const teacher = role === "regular_teacher" || role === "senior_teacher";
  if (
    !teacher ||
    !isCustomMode ||
    !year ||
    !term ||
    !datesDiffer({ year, term })
  )
    return null;
  return (
    <p role="note" className="mb-3 text-sm text-gray-700 dark:text-gray-300">
      Your time block's dates are being checked. Registers use{" "}
      {shortRange(term)}.
    </p>
  );
}
