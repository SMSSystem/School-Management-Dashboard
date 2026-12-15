// Routes for the school year: subjects, classes, terms, lessons, exams, assignments, results, gradebook, houses, calendar and schedule.
// Each route keeps its own role rule next to it. App.tsx puts the result inside <Routes>, which
// only accepts <Route> elements or a fragment of them, so this is a function, not a component.

import { Navigate, Route } from "react-router-dom";
import type { Role } from "@/lib/firebase";
import { canAuthorPlans, canManagePlans } from "@/lib/lessonPlanStatus";
import {
  canOpenLessonPlans,
  canOpenRubrics,
  canOpenStudentGroups,
  hasAdminView,
  hasStaffView,
} from "@/lib/roleCapabilities";
import {
  SubjectListPage,
  SubjectDetailPage,
  ClassListPage,
  ClassDetailPage,
  TermDetailPage,
  LessonListPage,
  ExamListPage,
  ExamBuilderPage,
  ExamPreviewPage,
  ExamTakePage,
  ExamReviewPage,
  ExamResultsPage,
  ExamPaperPage,
  AssignmentListPage,
  AssignmentDetailPage,
  RubricsListPage,
  StudentGroupsPage,
  GroupSetEditorPage,
  LessonNotesPage,
  LessonPlansPage,
  LessonPlanDetailPage,
  LessonPlanEditorPage,
  LessonPlanTemplatePage,
  OutdatedPlansPage,
  ResultListPage,
  GradebookPage,
  TermListPage,
  HousesListPage,
  HouseDetailPage,
  SchedulePage,
  AcademicCalendarPage,
  GradeEntryTrackingPage,
} from "@/routes/lazyPages";

export function academicRoutes(role: Role | null) {
  return (
    <>
      <Route path="/dashboard/list/subjects" element={<SubjectListPage />} />
      {/* Detail pages opened from the eye button on each list row.
          Same audience as the sidebar entry for the list: subjects
          and terms are admin-only, classes also open to teachers. */}
      <Route
        path="/dashboard/list/subjects/:id"
        element={
          hasAdminView(role) ? (
            <SubjectDetailPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      <Route path="/dashboard/list/classes" element={<ClassListPage />} />
      <Route
        path="/dashboard/list/classes/:id"
        element={
          hasStaffView(role) ? (
            <ClassDetailPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      <Route
        path="/dashboard/list/terms/:id"
        element={
          hasAdminView(role) ? (
            <TermDetailPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      <Route path="/dashboard/list/lessons" element={<LessonListPage />} />
      <Route path="/dashboard/list/exams" element={<ExamListPage />} />
      {/* The builder is for staff (a spectator reads it); the page itself checks access to the exam. */}
      <Route
        path="/dashboard/list/exams/:examId/build"
        element={
          hasStaffView(role) ? (
            <ExamBuilderPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      <Route
        path="/dashboard/list/exams/:examId/preview"
        element={
          hasStaffView(role) ? (
            <ExamPreviewPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      {/* Results and grading are for the staff who run the exam (a spectator reads them); the page checks access to the exam. */}
      <Route
        path="/dashboard/list/exams/:examId/results"
        element={
          hasStaffView(role) ? (
            <ExamResultsPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      {/* One student's paper, for the same staff and the spectator; the page checks access to the exam. */}
      <Route
        path="/dashboard/list/exams/:examId/results/:studentId"
        element={
          hasStaffView(role) ? (
            <ExamPaperPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      {/* Sitting an exam is for students only; the page checks the exam is for their class. */}
      <Route
        path="/dashboard/list/exams/:examId/take"
        element={
          role === "student" ? (
            <ExamTakePage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      {/* A student's review of their own paper (EXAM_PAPER_REVIEW_SPEC.md §8.4); never a parent (R2). */}
      <Route
        path="/dashboard/list/exams/:examId/review"
        element={
          role === "student" ? (
            <ExamReviewPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      <Route
        path="/dashboard/list/assignments"
        element={<AssignmentListPage />}
      />
      <Route
        path="/dashboard/list/assignments/:id"
        element={<AssignmentDetailPage />}
      />
      <Route
        path="/dashboard/list/rubrics"
        element={
          canOpenRubrics(role) ? (
            <RubricsListPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      {/* Student Groups (GROUP_WORK_SPEC.md section 7): staff and the spectator, not super_admin (no institution picker). */}
      <Route
        path="/dashboard/list/student-groups"
        element={canOpenStudentGroups(role) ? <StudentGroupsPage /> : <Navigate to="/dashboard" replace />}
      />
      <Route
        path="/dashboard/list/student-groups/:setId"
        element={canOpenStudentGroups(role) ? <GroupSetEditorPage /> : <Navigate to="/dashboard" replace />}
      />
      {/* super_admin is excluded in v1: there is no institution
          picker yet, so the page would have nothing to load. */}
      <Route
        path="/dashboard/list/lesson-notes"
        element={
          role === "institution_admin" ||
          role === "spectator" ||
          role === "senior_teacher" ||
          role === "regular_teacher" ||
          role === "student" ||
          role === "parent" ? (
            <LessonNotesPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      {/* Lesson plans (LESSON_PLANS_FEATURE_SPEC.md section 11.1): administrators, both teacher roles and the spectator,
          who reads them; only those who can write open the editor. */}
      <Route
        path="/dashboard/lesson-plans"
        element={canOpenLessonPlans(role) ? <LessonPlansPage /> : <Navigate to="/dashboard" replace />}
      />
      <Route
        path="/dashboard/lesson-plans/new"
        element={canAuthorPlans(role) ? <LessonPlanEditorPage /> : <Navigate to="/dashboard" replace />}
      />
      <Route
        path="/dashboard/lesson-plans/template"
        element={canManagePlans(role) ? <LessonPlanTemplatePage /> : <Navigate to="/dashboard" replace />}
      />
      <Route
        path="/dashboard/lesson-plans/outdated"
        element={canManagePlans(role) ? <OutdatedPlansPage /> : <Navigate to="/dashboard" replace />}
      />
      <Route
        path="/dashboard/lesson-plans/:id"
        element={canOpenLessonPlans(role) ? <LessonPlanDetailPage /> : <Navigate to="/dashboard" replace />}
      />
      <Route
        path="/dashboard/lesson-plans/:id/edit"
        element={canAuthorPlans(role) ? <LessonPlanEditorPage /> : <Navigate to="/dashboard" replace />}
      />
      <Route path="/dashboard/list/results" element={<ResultListPage />} />
      <Route
        path="/dashboard/list/gradebook"
        element={
          hasStaffView(role) ? (
            <GradebookPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      <Route path="/dashboard/list/terms" element={<TermListPage />} />
      <Route
        path="/dashboard/list/houses"
        element={
          role === "institution_admin" || role === "spectator" ? (
            <HousesListPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      <Route
        path="/dashboard/list/houses/:id"
        element={
          role === "institution_admin" || role === "spectator" ? (
            <HouseDetailPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      <Route path="/dashboard/schedule" element={<SchedulePage />} />
      <Route
        path="/dashboard/academic-calendar"
        element={
          role === "institution_admin" || role === "spectator" ? (
            <AcademicCalendarPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
      <Route
        path="/dashboard/admin/grade-entry-tracking"
        element={
          hasAdminView(role) ? (
            <GradeEntryTrackingPage />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />
    </>
  );
}
