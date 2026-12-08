import DialogShell from "@/components/DialogShell";
import { PRIMARY_BUTTON_CLS } from "@/components/exam/builder/builderStyles";
import type { ExamIntegritySummary } from "@/types/exams";
import ActivityReport from "./ActivityReport";

// When a student's exam page was left (docs/miscellaneous-specs/EXAM_IMAGES_AND_INTEGRITY_SPEC.md §9.4): the report the
// teacher can open from the results table. Read only, for anyone who can see the results.
export default function ActivityTimelineDialog({
  studentName,
  summary,
  onClose,
}: {
  studentName: string;
  summary: ExamIntegritySummary;
  onClose: () => void;
}) {
  return (
    <DialogShell
      title={`When ${studentName} left the exam page`}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        <ActivityReport summary={summary} />
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className={PRIMARY_BUTTON_CLS}
            style={{ backgroundColor: "var(--brand-button-bg, #0284c7)" }}
          >
            Close
          </button>
        </div>
      </div>
    </DialogShell>
  );
}
