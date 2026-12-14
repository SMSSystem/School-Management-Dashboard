import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { TOTAL_SUBMISSION_BUDGET } from "@/lib/fileLimits";
import {
  useLargePaused,
  useSetLargePaused,
  useTotalSubmissionBytes,
} from "@/hooks/useSubmissionSpace";
import SpaceMeter from "./SpaceMeter";

// Every school's submission space and the pause switch, on the super_admin Home (SUBMISSION_FILES_SPEC.md S6, S11,
// section 3, PR E2). Pausing stops large submissions (over 500 KB) in every school at once, with no deploy; small ones
// still go through. Pausing asks first; resuming doesn't.

export default function SubmissionSpaceAdminCard() {
  const total = useTotalSubmissionBytes();
  const paused = useLargePaused();
  const setPaused = useSetLargePaused();
  const [confirming, setConfirming] = useState(false);
  const isPaused = paused.data === true;

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl p-4 flex flex-col gap-3 h-full">
      <div>
        <h2 className="text-lg font-semibold">Submission space, all schools</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Students' submitted files in every school. Each school's share is in
          the Institutions table.
        </p>
      </div>
      {total.isError ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">—</p>
      ) : (
        <SpaceMeter
          label="Submission space used by all schools"
          bytes={total.data}
          budget={TOTAL_SUBMISSION_BUDGET}
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-gray-700 dark:text-gray-200">
          Large submissions:{" "}
          <strong>
            {paused.data === undefined ? "…" : isPaused ? "Paused" : "Open"}
          </strong>
        </p>
        <button
          type="button"
          disabled={paused.data === undefined || setPaused.isPending}
          onClick={() =>
            isPaused ? setPaused.mutate(false) : setConfirming(true)
          }
          className="text-sm px-3 py-1.5 rounded-md bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-200 dark:hover:bg-gray-600 disabled:opacity-50"
        >
          {isPaused ? "Resume large submissions" : "Pause large submissions"}
        </button>
      </div>
      <p role="status" className="text-xs text-gray-600 dark:text-gray-300">
        {setPaused.isError ? "Could not change the switch. Try again." : ""}
      </p>
      {confirming && (
        <ConfirmDialog
          title="Pause large submissions?"
          message="Students in every school will be unable to submit work over 500 KB until you resume. Smaller work still goes through."
          confirmLabel="Pause"
          tone="danger"
          onConfirm={() => {
            setConfirming(false);
            setPaused.mutate(true);
          }}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
