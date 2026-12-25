import { useNextStep } from "nextstepjs";
import { useSidebar } from "@/lib/SidebarContext";
import type { PeopleTourName } from "@/lib/peopleTourSteps";

// "Take a tour" on the Lesson Plans list ("lessonPlans", lib/lessonPlanTourSteps.ts), in the editor
// ("lessonPlanEditor", lib/lessonPlanEditorTourSteps.ts), on the four people lists (lib/peopleTourSteps.ts), on an
// online exam's results page ("examResults", lib/examResultsTourSteps.ts), on a student's paper review ("examReview",
// lib/examReviewTourSteps.ts), on Password requests ("passwordRequests", lib/passwordRequestsTourSteps.ts), and on the
// Assignments list and an assignment's page ("assignments", "assignmentPage", and "groupAssignmentPage" on a group
// assignment, lib/assignmentTourSteps.ts), and on Student Groups and a set's groups ("studentGroups",
// "groupSetEditor", lib/studentGroupsTourSteps.ts), and on the Subject Register ("subjectRegister",
// lib/subjectRegisterTourSteps.ts): each page tour starts only from this button, never by itself,
// and only once the page has drawn what it spotlights.

export default function TourButton({
  tour,
}: {
  tour:
    | "lessonPlans"
    | "lessonPlanEditor"
    | "examResults"
    | "examReview"
    | "passwordRequests"
    | "assignments"
    | "assignmentPage"
    | "groupAssignmentPage"
    | "studentGroups"
    | "groupSetEditor"
    | "subjectRegister"
    | PeopleTourName;
}) {
  const { startNextStep } = useNextStep();
  const { collapseForTour } = useSidebar();
  return (
    <button
      type="button"
      title="Take a tour of this page"
      onClick={() => {
        collapseForTour();
        startNextStep(tour);
      }}
      className="inline-flex min-h-11 items-center rounded-md border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700 print:hidden"
    >
      Take a tour
    </button>
  );
}
