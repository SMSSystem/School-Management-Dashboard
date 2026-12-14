import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useAuth } from "@/lib/AuthContext";
import { SCHOOL_SUBMISSION_BUDGET } from "@/lib/fileLimits";
import {
  useFreeSpaceNow,
  useSchoolSubmissionBytes,
} from "@/hooks/useSubmissionSpace";
import { FREE_SPACE_BATCH } from "@/lib/submissionUpload/spaceUsage";
import SpaceMeter from "./SpaceMeter";

// The school's submission space on the admin Home (SUBMISSION_FILES_SPEC.md S31, sections 3 and 8, PR E2): the meter,
// and Free space now, which removes the files of up to 50 submissions already past their removal date per click.

function resultText(r: { removed: number; failed: number; more: boolean }) {
  const parts = [
    r.removed === 0 && r.failed === 0
      ? "Nothing to remove: no files are past their removal date."
      : `Removed the files of ${r.removed} submission${r.removed === 1 ? "" : "s"}.`,
  ];
  if (r.failed > 0)
    parts.push(`${r.failed} could not be removed; they will be tried again.`);
  if (r.more) parts.push("More remain: click Free space now again.");
  return parts.join(" ");
}

export default function SubmissionSpaceCard() {
  const { institutionId } = useAuth();
  const school = institutionId && institutionId !== "*" ? institutionId : null;
  const bytes = useSchoolSubmissionBytes(school);
  const free = useFreeSpaceNow(school);
  const [confirming, setConfirming] = useState(false);

  return (
    <div
      id="tour-home-submission-space"
      className="bg-white dark:bg-gray-800 rounded-xl p-4 flex flex-col gap-3 h-full"
    >
      <div>
        <h2 className="text-lg font-semibold">Submission space</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Students' submitted files. Files are removed at the end of the term,
          or 14 days after grading.
        </p>
      </div>
      {bytes.isError ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">—</p>
      ) : (
        <SpaceMeter
          label="Submission space used"
          bytes={bytes.data}
          budget={SCHOOL_SUBMISSION_BUDGET}
        />
      )}
      <div className="mt-auto flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={!school || free.isPending}
          className="self-start text-sm px-3 py-1.5 rounded-md bg-sky-700 text-white hover:bg-sky-800 disabled:opacity-50"
        >
          {free.isPending ? "Freeing space…" : "Free space now"}
        </button>
        <p role="status" className="text-xs text-gray-600 dark:text-gray-300">
          {free.isError
            ? "Could not look for files to remove. Try again later."
            : free.data
              ? resultText(free.data)
              : ""}
        </p>
      </div>
      {confirming && (
        <ConfirmDialog
          title="Free space now?"
          message={`This removes the files of up to ${FREE_SPACE_BATCH} submissions already past their removal date. Grades and file names stay. Removed files can't be brought back.`}
          confirmLabel="Free space"
          onConfirm={() => {
            setConfirming(false);
            free.mutate();
          }}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
