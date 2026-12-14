import { DATA_MODE } from "@/lib/data";
import { useSchoolSubmissionBytes } from "@/hooks/useSubmissionSpace";
import { SCHOOL_SUBMISSION_BUDGET } from "@/lib/fileLimits";
import { formatSpace, meterState } from "@/lib/submissionUpload/spaceUsage";

// One school's submission space in the super_admin's Institutions table (PR E2, owner 2026-12-14): one cached read of
// the school's counter per row shown. Red past the school's budget, amber from 80%.

const TONE = {
  ok: "text-gray-600 dark:text-gray-300",
  warn: "text-amber-800 dark:text-amber-300",
  over: "text-red-700 dark:text-red-300",
} as const;

export default function SchoolSpaceCell({
  institutionId,
}: {
  institutionId: string;
}) {
  const { data, isError } = useSchoolSubmissionBytes(institutionId);
  if (DATA_MODE !== "live") return <span className="text-gray-400">—</span>;
  if (data === undefined)
    return <span className="text-gray-400">{isError ? "—" : "…"}</span>;
  const state = meterState(data, SCHOOL_SUBMISSION_BUDGET);
  return (
    <span
      className={TONE[state.level]}
      title={`${state.percent}% of ${formatSpace(SCHOOL_SUBMISSION_BUDGET)}`}
    >
      {formatSpace(data)}
    </span>
  );
}
