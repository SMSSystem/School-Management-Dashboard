import { STATUS_CHIP_CLS, STATUS_LABEL } from "@/lib/lessonPlanStatus";
import type { LessonPlanStatus } from "@/types/lessonPlans";

// A plan's status as a chip: the word always shows, so the colour is never the only sign (WCAG 1.4.1).
export default function StatusChip({ status }: { status: LessonPlanStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_CHIP_CLS[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}
