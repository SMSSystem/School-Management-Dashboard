import type { MoreMenuItem } from "@/components/exam/builder/BuilderMoreMenu";

/** Turn on review in the phone's More menu (EXAM_PAPER_REVIEW_SPEC.md §8.3): none when it is not shown. */
export function turnOnReviewMenu(
  review: { shown: boolean; disabledReason: string | null },
  busy: boolean,
  onClick: () => void,
): MoreMenuItem[] {
  if (!review.shown) return [];
  return [
    {
      label: "Turn on review",
      onClick,
      disabled: busy || review.disabledReason !== null,
      title: review.disabledReason ?? undefined,
    },
  ];
}
