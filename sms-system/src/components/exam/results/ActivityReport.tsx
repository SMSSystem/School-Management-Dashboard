import {
  ACTIVITY_NOTES,
  describeTimeline,
  integrityCellText,
} from "@/lib/examActivityReport";
import type { ExamIntegritySummary } from "@/types/exams";

// When a student's exam page was left (docs/miscellaneous-specs/EXAM_IMAGES_AND_INTEGRITY_SPEC.md §9.4): the figures, the
// Review mark and the timeline. Shown in the results table's Timeline dialog and on the staff paper
// (EXAM_PAPER_REVIEW_SPEC.md §8.1). It says what a browser can and cannot tell, because a Review mark is a reason to look
// and never a finding.
export default function ActivityReport({
  summary,
}: {
  summary: ExamIntegritySummary;
}) {
  const lines = describeTimeline(summary.timeline);
  // The kept timeline holds the longest spells when there were more than it can hold.
  const partial = summary.leaves + summary.acts > lines.length;
  return (
    <div className="flex flex-col gap-3 text-sm text-gray-700 dark:text-gray-300">
      <p className="font-medium text-gray-900 dark:text-gray-100">
        {integrityCellText(summary)}
        {summary.acts > 0 &&
          `; ${summary.acts} other thing${summary.acts === 1 ? "" : "s"} recorded (copy, print and the like)`}
      </p>
      {summary.review && (
        <p className="rounded-md bg-amber-50 p-2 text-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
          Review: more than the usual for an exam of this length. Worth a look;
          not a finding.
        </p>
      )}

      {lines.length === 0 ? (
        <p>No timeline was kept for this student.</p>
      ) : (
        <>
          {/* A phone gets a line per entry; the table keeps its three columns from md up. */}
          <ul className="flex flex-col gap-2 md:hidden" aria-label="Timeline">
            {lines.map((l, i) => (
              <li
                key={`${l.when}-${i}`}
                className="rounded-md p-2 ring-1 ring-gray-200 dark:ring-gray-700"
              >
                <p>
                  <span className="mr-2 tabular-nums font-medium">
                    {l.when}
                  </span>
                  {l.what}
                </p>
                {l.away && (
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Away for {l.away}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <table className="hidden w-full text-left md:table">
            <thead>
              <tr className="text-xs text-gray-500 dark:text-gray-400">
                <th className="pb-1 pr-3 font-medium">Into the exam</th>
                <th className="pb-1 pr-3 font-medium">What</th>
                <th className="pb-1 font-medium">Away for</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr
                  key={`${l.when}-${i}`}
                  className="border-t border-gray-200 dark:border-gray-700"
                >
                  <td className="py-1 pr-3 tabular-nums">{l.when}</td>
                  <td className="py-1 pr-3">{l.what}</td>
                  <td className="py-1">{l.away}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {partial && lines.length > 0 && (
        <p className="text-xs">
          The timeline holds the longest spells away; there were more leaves
          than are listed.
        </p>
      )}

      <ul className="list-disc pl-5 text-xs text-gray-500 dark:text-gray-400">
        {ACTIVITY_NOTES.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}
