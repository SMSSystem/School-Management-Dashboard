import { Link } from "react-router-dom";
import { setRebuildPending } from "@/lib/nonSchoolDaysSave";

// The H5 notice (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md 7.4, H11): one per term a holiday change marked,
// shown to every admin until one dismisses it or a rebuild on Rebuild Summaries finishes.

const REBUILD_ROUTE = "/dashboard/admin/rebuild-attendance-summaries";
const NOTICE_CLS =
  "flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200";

export function RebuildNotices({
  institutionId,
  terms,
  busyId,
  onDismiss,
}: {
  institutionId: string;
  terms: { id: string; name: string }[];
  busyId: string | null;
  /** Runs the dismiss write under the manager's busy and error handling. */
  onDismiss: (busyId: string, dismiss: () => Promise<void>) => void;
}) {
  return terms.map((t) => (
    <div key={t.id} role="status" className={NOTICE_CLS}>
      <span>
        Attendance percentages for {t.name} now count different days. Rebuild
        them in{" "}
        <Link to={REBUILD_ROUTE} className="font-medium underline">
          Rebuild Summaries
        </Link>
        .
      </span>
      <button
        type="button"
        disabled={busyId === `rebuild-${t.id}`}
        onClick={() =>
          onDismiss(`rebuild-${t.id}`, () =>
            setRebuildPending(institutionId, [t.id], false),
          )
        }
        className="min-h-11 px-2 font-medium underline disabled:opacity-50"
      >
        Dismiss
      </button>
    </div>
  ));
}
