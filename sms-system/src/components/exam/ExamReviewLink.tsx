import { Link } from "react-router-dom";
import { formatExamDateTime } from "@/lib/examDateTime";
import { reviewHref, type ReviewEntry } from "@/lib/examReview";

// The student's Review action on their Exams list (EXAM_PAPER_REVIEW_SPEC.md §8.4): a link once the review is open, the
// opening time before that, and nothing when the exam has review off. `touch`: on a card the link is 44 px tall.
export default function ExamReviewLink({
  examId,
  title,
  review,
  touch = false,
}: {
  examId: string;
  title: string;
  review: ReviewEntry;
  touch?: boolean;
}) {
  if (!review) return null;
  if (!review.open) {
    return (
      <span className="block text-xs text-gray-500 dark:text-gray-400">
        Review from {formatExamDateTime(review.opensAtMs)}
      </span>
    );
  }
  return (
    <Link
      to={reviewHref(examId)}
      aria-label={`Review your paper: ${title}`}
      className={`inline-flex items-center text-sky-700 underline hover:text-sky-900 dark:text-sky-300 ${
        touch ? "min-h-11 text-sm" : "text-xs"
      }`}
    >
      Review
    </Link>
  );
}
