import { lazy, Suspense, useState } from "react";
import { useSessionChanges } from "@/lib/sessionChangesQuery";

// A time block's "Session changes" button (SESSION_CHANGES_SPEC.md section 7, PR SC-D2). Nothing is read until it's
// pressed: the list loads with the dialog, and the button then shows the count from the same cached query.
const SessionChangesDialog = lazy(() => import("./SessionChangesDialog"));

export function SessionChangesButton({
  institutionId,
  termId,
  blockName,
  mayDelete,
}: {
  institutionId: string;
  termId: string;
  blockName: string;
  mayDelete: boolean;
}) {
  const [open, setOpen] = useState(false);
  const cached = useSessionChanges(institutionId, [termId], false).data;
  const label = cached
    ? `Session changes (${cached.changes.length})`
    : "Session changes";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`See the session changes of ${blockName}`}
        aria-label={`${label} of ${blockName}`}
        className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-sky-700 ring-1 ring-sky-200 hover:bg-sky-50 dark:text-sky-300 dark:ring-sky-800 dark:hover:bg-sky-950/40"
      >
        {label}
      </button>
      {open && (
        <Suspense fallback={null}>
          <SessionChangesDialog
            institutionId={institutionId}
            termId={termId}
            blockName={blockName}
            mayDelete={mayDelete}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
