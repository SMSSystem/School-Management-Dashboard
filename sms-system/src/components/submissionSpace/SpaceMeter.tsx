import { formatSpace, meterState } from "@/lib/submissionUpload/spaceUsage";

// A space meter (SUBMISSION_FILES_SPEC.md S31, section 3, PR E2): "{used} of {budget}", a bar, a warning from 80%,
// and "over by" past the budget, which small submissions can still reach (S11).

const BAR = {
  ok: "bg-sky-500",
  warn: "bg-amber-500",
  over: "bg-red-600",
} as const;

export default function SpaceMeter({
  label,
  bytes,
  budget,
}: {
  label: string;
  bytes: number | undefined;
  budget: number;
}) {
  if (bytes === undefined) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  }
  const state = meterState(bytes, budget);
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-gray-700 dark:text-gray-200">
        <span className="text-2xl font-semibold">{formatSpace(bytes)}</span> of{" "}
        {formatSpace(budget)} ({state.percent}%)
      </p>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={budget}
        aria-valuenow={Math.min(bytes, budget)}
        aria-valuetext={`${formatSpace(bytes)} of ${formatSpace(budget)}`}
        className="h-2 w-full rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden"
      >
        <div
          className={`h-full ${BAR[state.level]}`}
          style={{ width: `${Math.min(100, state.percent)}%` }}
        />
      </div>
      {state.level === "warn" && (
        <p className="text-xs text-amber-800 dark:text-amber-300">
          Over 80% used. Large submissions stop when it is full.
        </p>
      )}
      {state.level === "over" && (
        <p className="text-xs text-red-700 dark:text-red-300">
          Over by {formatSpace(state.overBy)}. Only small submissions (500 KB or
          less) go through until space is freed.
        </p>
      )}
    </div>
  );
}
