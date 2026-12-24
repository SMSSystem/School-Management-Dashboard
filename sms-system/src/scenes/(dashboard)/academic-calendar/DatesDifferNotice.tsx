import { useId, useState } from "react";
import { shortRange, type DateRange } from "@/lib/blockDates";

/**
 * "Dates differ" on a time block card (SESSION_CHANGES_SPEC.md 6.2, SC11, SC12): the block's year doc and term doc
 * disagree, so days off and registers follow different dates. An institution admin picks a range (the term's is
 * recommended, as registers and the Schedule use it) and Make them match opens Edit dates with it; others see the text.
 */
export function DatesDifferNotice({
  year,
  term,
  onMatch,
}: {
  year: DateRange;
  term: DateRange;
  /** Omitted for a read-only role: no choice or button. */
  onMatch?: (range: DateRange) => void;
}) {
  const [choice, setChoice] = useState<"term" | "year">("term");
  const name = useId();
  const options = [
    {
      value: "term" as const,
      range: term,
      label: `${shortRange(term)} (registers, Schedule)`,
      recommended: true,
    },
    {
      value: "year" as const,
      range: year,
      label: `${shortRange(year)} (days off, holidays)`,
      recommended: false,
    },
  ];
  return (
    <div
      role="status"
      className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
    >
      <p>
        This block's dates differ: {shortRange(year)} (days off, holidays) and{" "}
        {shortRange(term)} (registers, Schedule).
      </p>
      {onMatch && (
        <fieldset className="mt-2 flex flex-col gap-1">
          <legend className="font-medium">Use one range for both</legend>
          {options.map((o) => (
            <label key={o.value} className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name={name}
                title={`Use ${shortRange(o.range)}`}
                checked={choice === o.value}
                onChange={() => setChoice(o.value)}
              />
              {o.label}
              {o.recommended && (
                <span className="rounded bg-amber-200 px-1.5 py-0.5 font-medium text-amber-950 dark:bg-amber-800 dark:text-amber-50">
                  Recommended
                </span>
              )}
            </label>
          ))}
          <button
            type="button"
            title="Open Edit dates with the chosen range"
            onClick={() => onMatch(choice === "term" ? term : year)}
            className="mt-1 inline-flex min-h-11 w-fit items-center rounded-md px-3 text-sm font-medium text-amber-950 ring-1 ring-amber-400 hover:bg-amber-100 dark:text-amber-50 dark:ring-amber-700 dark:hover:bg-amber-900/40"
          >
            Make them match
          </button>
        </fieldset>
      )}
    </div>
  );
}
