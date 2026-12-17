import { useEffect, useRef, useState } from "react";
import { StatusBadge } from "../StatusBadge";
import { SubmissionFiles } from "../SubmissionFiles";
import type { Submission } from "@/lib/assignmentDetailLogic";
import { closingDayLabel, submitBlockedReason } from "@/lib/submissionChecks";
import {
  formatBytes,
  limitMb,
  RECORD_FILES_MAX,
  SUBMISSION_FILE_BYTES,
  SUBMISSION_TOTAL_BYTES,
} from "@/lib/fileLimits";
import { useOffline } from "@/hooks/useOffline";
import { usePickedSubmissionFiles } from "@/hooks/usePickedSubmissionFiles";
import {
  activeFiles,
  fileSendStates,
  listProblem,
  sameFiles,
  type SendState,
} from "@/lib/submissionUpload/pickedFiles";
import { submissionFileList } from "@/lib/submissionUpload/uploadPlan";
import type { SubmissionUploadState } from "@/hooks/useSubmissionUpload";
import { FilePicker } from "./FilePicker";
import { PickedFileList } from "./PickedFileList";
import { UploadMessages, UploadProgress } from "./UploadStatus";
import { BUTTON, PRIMARY_BUTTON } from "./uploadStyles";
import { GroupWorkHeader } from "./GroupWorkHeader";
import { studentPanelView, type StudentGroupPanel } from "@/lib/groupWorkPanel";

// The size of everything handed in, in either shape (the spec's e2e 08 reads "Attempt N ·" from this line).
const submittedBytes = (submission: Submission): number =>
  submissionFileList(submission).reduce((sum, file) => sum + file.size, 0);

const LIMITS = `PDF, Word, PowerPoint or photos (JPEG, PNG or WEBP): up to ${RECORD_FILES_MAX} files, ${limitMb(SUBMISSION_FILE_BYTES)} MB each and ${limitMb(SUBMISSION_TOTAL_BYTES)} MB in total. Large photos are made smaller.`;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// A student's own submission, with their files to download, and the picker to submit or resubmit
// (SUBMISSION_FILES_SPEC.md sections 3, 5 and 11, PRs C1 and D1). Choose files or Take photo adds to a list, where each
// file shows its size and can be removed; Submit sends the whole list, with progress, Cancel and Retry. The picker is
// off, with the reason, once the assignment has closed (S14), the work is graded (S19), all attempts are used, or the
// device is offline; the rules refuse those writes anyway. Loaded as its own chunk, for students only.
export default function StudentSubmissionSection({
  mySubmission,
  closeAtMs,
  upload,
  group = null,
}: {
  /** The student's own submission, or their group's when they hand in with it. */
  mySubmission: Submission | null;
  /** The assignment's closing time (submissionsCloseAt), when stored. */
  closeAtMs: number | undefined;
  upload: SubmissionUploadState;
  /** On a group assignment (GROUP_WORK_SPEC.md section 8, PR W2b2): the student's group, or why they hand in alone. */
  group?: StudentGroupPanel | null;
}) {
  const offline = useOffline();
  const picked = usePickedSubmissionFiles();
  const blocked = submitBlockedReason({
    status: mySubmission?.status,
    attempts: mySubmission?.currentAttemptNumber,
    closeAtMs,
    nowMs: Date.now(),
  });
  const closeLabel =
    closeAtMs !== undefined ? closingDayLabel(closeAtMs) : null;
  // A row fading out after Remove is still shown but no longer counts.
  const active = activeFiles(picked.list);
  const sizes = active.map((f) => f.file.size);
  const problem = listProblem(picked.list);
  const count = active.length;
  const sendStates = upload.sending
    ? new Map<string, SendState>(
        fileSendStates(sizes, upload.progress?.sentBytes ?? 0).map((s, i) => [
          active[i].id,
          s,
        ]),
      )
    : null;

  const focus = useFocusAfterUpload(upload.sending);
  const handedIn = (ok: boolean) => {
    if (ok) picked.clear();
    focus.after(ok ? "picker" : "submit");
  };
  const submit = () => {
    if (count === 0 || problem) return;
    void upload.start(active.map((f) => f.file)).then(handedIn);
  };

  const view = studentPanelView(group);
  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded-md flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{view.heading}</h2>
      <GroupWorkHeader group={group} />
      <SubmittedWork
        mySubmission={mySubmission}
        canResubmit={!blocked}
        closeLabel={closeLabel}
        loading={view.loading}
        submittedText={view.submittedText}
        nobody={view.nobody}
      />

      {view.waiting ? null : blocked ? (
        <p className="text-xs text-gray-600 dark:text-gray-300">{blocked}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {!upload.sending && (
            <PickerArea
              resubmitting={mySubmission !== null && count === 0}
              offline={offline}
              closeLabel={closeLabel}
              notice={picked.notice}
              pickerButton={focus.pickerButton}
              onPick={picked.add}
            />
          )}
          <PickedFileList
            list={picked.list}
            sendStates={sendStates}
            sending={upload.sending}
            onRemove={picked.remove}
            onEmpty={() => focus.pickerButton.current?.focus()}
          />
          {upload.sending && <UploadProgress upload={upload} sizes={sizes} />}
          <SubmitBar
            sending={upload.sending}
            count={count}
            label={`${mySubmission ? "Resubmit" : "Submit"} ${plural(count, "file")}`}
            problem={problem}
            offline={offline}
            submitButton={focus.submitButton}
            onSubmit={submit}
            onCancel={() => {
              focus.after("submit");
              upload.cancel();
            }}
          />
        </div>
      )}
      <UploadMessages
        upload={upload}
        sizes={sizes}
        offline={offline}
        onRetry={
          sameFiles(picked.list, upload.retryFiles)
            ? () => void upload.retry().then(handedIn)
            : null
        }
      />
    </div>
  );
}

// After Cancel or a failure, focus goes back to Submit; after a submission, to Choose files (section 11.3). Neither
// is on screen while files are sent, so focus moves once sending ends. A request may come before or after the
// upload's last render, so it also bumps a counter that runs the effect again.
function useFocusAfterUpload(sending: boolean) {
  const pickerButton = useRef<HTMLLabelElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const next = useRef<"submit" | "picker" | null>(null);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (sending || !next.current) return;
    (next.current === "picker" ? pickerButton : submitButton).current?.focus();
    next.current = null;
  }, [sending, asked]);
  const after = (target: "submit" | "picker") => {
    next.current = target;
    setAsked((n) => n + 1);
  };
  return { pickerButton, submitButton, after };
}

// The work handed in: attempt and size, status, the files to download, the grade, and the Returned note.
function SubmittedWork({
  mySubmission,
  canResubmit,
  closeLabel,
  loading,
  submittedText,
  nobody,
}: {
  /** The student's group is still loading. */
  loading: boolean;
  mySubmission: Submission | null;
  canResubmit: boolean;
  closeLabel: string | null;
  /** A group's work: "Submitted by {name} for {group} on {date}." (section 11.7). */
  submittedText: string | null;
  nobody: string;
}) {
  if (loading)
    return (
      <p className="text-sm text-gray-600 dark:text-gray-300 italic">
        Loading…
      </p>
    );
  if (!mySubmission) {
    return (
      <p className="text-sm text-gray-600 dark:text-gray-300 italic">
        {nobody}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <span className="text-xs text-gray-600 dark:text-gray-300">
          Attempt {mySubmission.currentAttemptNumber} ·{" "}
          {formatBytes(submittedBytes(mySubmission))}
        </span>
        <StatusBadge status={mySubmission.status} />
      </div>
      {submittedText && (
        <p className="text-xs text-gray-600 dark:text-gray-300">
          {submittedText}
        </p>
      )}
      <SubmissionFiles submission={mySubmission} canDownload />
      {mySubmission.status === "graded" && (
        <div className="text-sm rounded-md bg-gray-50 dark:bg-gray-900 p-3">
          <p className="font-medium">
            Grade: {mySubmission.grade} / {mySubmission.maxGrade}
          </p>
          {mySubmission.feedback && (
            <p className="text-gray-600 dark:text-gray-300 mt-1">
              {mySubmission.feedback}
            </p>
          )}
        </div>
      )}
      {mySubmission.status === "returned" && canResubmit && closeLabel && (
        <p className="text-sm text-gray-700 dark:text-gray-200">
          Your teacher returned this work. You can resubmit until {closeLabel}.
        </p>
      )}
    </div>
  );
}

// Why the list can't be sent yet, then Submit, or Cancel while sending. The bar sticks to the bottom of the screen on a
// phone, so it stays in reach (section 11.1). Nothing shows while the list is empty.
function SubmitBar({
  sending,
  count,
  label,
  problem,
  offline,
  submitButton,
  onSubmit,
  onCancel,
}: {
  sending: boolean;
  count: number;
  label: string;
  problem: string | null;
  offline: boolean;
  submitButton: React.RefObject<HTMLButtonElement | null>;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  if (count === 0 && !sending) return null;
  return (
    <>
      {problem && !sending && (
        <p className="text-xs text-gray-700 dark:text-gray-200">{problem}</p>
      )}
      <div className="sticky bottom-0 z-10 -mx-4 flex items-center gap-3 border-t border-gray-200 bg-white px-4 py-3 dark:border-gray-700 dark:bg-gray-800 sm:static sm:mx-0 sm:border-0 sm:p-0">
        {sending ? (
          <button type="button" onClick={onCancel} className={BUTTON}>
            Cancel
          </button>
        ) : (
          <button
            ref={submitButton}
            type="button"
            onClick={onSubmit}
            disabled={offline || problem !== null}
            className={PRIMARY_BUTTON}
          >
            {label}
          </button>
        )}
      </div>
    </>
  );
}

// Choose files, Take photo and the drop zone, with the limits, the closing time and why some files weren't added.
function PickerArea({
  resubmitting,
  offline,
  closeLabel,
  notice,
  pickerButton,
  onPick,
}: {
  resubmitting: boolean;
  offline: boolean;
  closeLabel: string | null;
  notice: string | null;
  pickerButton: React.RefObject<HTMLLabelElement | null>;
  onPick: (files: File[]) => void;
}) {
  return (
    <>
      {resubmitting && (
        <p className="text-xs text-gray-600 dark:text-gray-300">
          To resubmit, add your files again: a resubmission replaces all of
          them.
        </p>
      )}
      <FilePicker
        disabled={offline}
        pickerButton={pickerButton}
        onPick={onPick}
      />
      <p className="text-xs text-gray-600 dark:text-gray-300">
        {offline
          ? "Submitting needs a connection. Try again when you're back online."
          : LIMITS}
      </p>
      {closeLabel && (
        <p className="text-xs text-gray-600 dark:text-gray-300">
          Closes on {closeLabel} at 11:59 pm Jamaica time.
        </p>
      )}
      {notice && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-300">
          {notice}
        </p>
      )}
    </>
  );
}
