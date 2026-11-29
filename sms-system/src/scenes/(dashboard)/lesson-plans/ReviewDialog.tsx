import { useId, useState } from "react";
import DialogShell from "@/components/DialogShell";
import { LESSON_PLAN_LIMITS as L } from "@/lib/lessonPlanLimits";

// A reviewer's decision on a submitted plan (LESSON_PLANS_FEATURE_SPEC.md L2, section 11.3): Mark reviewed, with an
// optional note, or Return with comment, where the comment is required because it tells the author what to change.

export type ReviewDecision = "reviewed" | "returned";

const COPY: Record<
  ReviewDecision,
  { title: string; label: string; hint: string; confirm: string }
> = {
  reviewed: {
    title: "Mark this plan reviewed?",
    label: "Note for the author (optional)",
    hint: "The plan is locked once reviewed.",
    confirm: "Mark reviewed",
  },
  returned: {
    title: "Return this plan?",
    label: "What should the author change?",
    hint: "The author can edit the plan and submit it again.",
    confirm: "Return with comment",
  },
};

const BTN =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-gray-300 px-4 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:hover:bg-gray-700";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-sky-700 px-4 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-50";

export default function ReviewDialog({
  decision,
  busy,
  online,
  error,
  onConfirm,
  onCancel,
}: {
  decision: ReviewDecision;
  busy: boolean;
  online: boolean;
  error: string | null;
  onConfirm: (comment: string) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [comment, setComment] = useState("");
  const [missing, setMissing] = useState(false);
  const copy = COPY[decision];
  const submit = () => {
    if (decision === "returned" && !comment.trim()) {
      setMissing(true);
      return;
    }
    onConfirm(comment);
  };
  const problem = missing
    ? "Write a comment so the author knows what to change."
    : !online
      ? "You're offline. Reviewing needs the internet."
      : error;
  return (
    <DialogShell title={copy.title} onClose={onCancel} busy={busy}>
      <p className="text-sm text-gray-600 dark:text-gray-300">{copy.hint}</p>
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="text-sm font-medium">
          {copy.label}
        </label>
        <textarea
          id={id}
          rows={5}
          maxLength={L.reviewComment}
          value={comment}
          onChange={(e) => {
            setComment(e.target.value);
            setMissing(false);
          }}
          aria-invalid={missing}
          aria-describedby={`${id}-count`}
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-sky-400 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
        />
        <p
          id={`${id}-count`}
          className="text-right text-xs text-gray-600 dark:text-gray-300"
        >
          {comment.length} / {L.reviewComment}
        </p>
      </div>
      <p
        className="min-h-5 text-sm text-red-600 dark:text-red-400"
        aria-live="polite"
      >
        {problem}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          className={BTN}
          onClick={onCancel}
          disabled={busy}
        >
          Cancel
        </button>
        <button
          type="button"
          className={PRIMARY}
          onClick={submit}
          disabled={busy || !online}
        >
          {busy ? "Saving…" : copy.confirm}
        </button>
      </div>
    </DialogShell>
  );
}
