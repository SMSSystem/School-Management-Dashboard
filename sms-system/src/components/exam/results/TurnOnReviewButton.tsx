import { Eye } from "lucide-react";
import { SECONDARY_BUTTON_CLS } from "@/components/exam/builder/builderStyles";

// Turn on review on a computer (EXAM_PAPER_REVIEW_SPEC.md §8.3, R14, R16): for an exam from before the student review.
// Off, with the reason shown as text as well as its title, for an exam finalized before its papers were kept.
export default function TurnOnReviewButton({
  disabledReason,
  busy,
  onClick,
}: {
  disabledReason: string | null;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <>
      <button
        type="button"
        id="exam-turn-on-review"
        onClick={onClick}
        disabled={busy || disabledReason !== null}
        title={disabledReason ?? undefined}
        className={SECONDARY_BUTTON_CLS}
      >
        <Eye className="h-4 w-4" aria-hidden="true" /> Turn on review
      </button>
      {disabledReason && (
        <span className="text-xs text-gray-500 dark:text-gray-400">
          {disabledReason}
        </span>
      )}
    </>
  );
}
