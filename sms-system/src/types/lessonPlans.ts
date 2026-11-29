// Lesson plans (docs/miscellaneous-specs/LESSON_PLANS_FEATURE_SPEC.md section 7).
// Part of what src/lib/firebase.ts re-exports, so `import { X } from '@/lib/firebase'` keeps working.
// Keep this file free of imports from firebase.ts: it holds shapes, not the Firebase app.

import type { Timestamp } from "firebase/firestore";

/** Draft → Submitted → Reviewed, or Returned for changes; an administrator's own plan goes Draft → Ready (L2, O1). */
export type LessonPlanStatus =
  | "draft"
  | "submitted"
  | "returned"
  | "reviewed"
  | "ready";

export type LessonPlanAuthorRole =
  | "institution_admin"
  | "senior_teacher"
  | "regular_teacher";

/** One file of a plan, as listed on the plan (its content is in lessonPlans/{id}/attachment/{id}). */
export type LessonPlanFile = {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
};

// institutions/{institutionId}/lessonPlans/{planId}: what lists show, kept small (about 1-2 KB). The sections are in
// body/current, read only when a plan is opened (section 7.2).
export type LessonPlanDocument = {
  institutionId: string;
  title: string;
  subjectId: string;
  subjectName: string;
  /** 1 to 5 classes, all taking the subject; names in the same order. */
  classIds: string[];
  classNames: string[];
  /** A term (academic calendar) or a time block (custom calendar). */
  termId: string;
  termName: string;
  /** 'YYYY-MM-DD', 1 to 10, sorted, no repeats. */
  lessonDates: string[];
  /** lessonDates[0], for ordering and queries. */
  firstLessonDate: string;
  /** Week of the term or block the first lesson falls in, counted from 1 (L6). */
  week: number;
  /** The timetable slots the dates match (LP3). */
  slotIds?: string[];
  /** Each slot as it read when chosen ("Mon, Wed 09:00–09:45 · 5A"), so the plan shows it without a read. */
  slotLabels?: string[];
  status: LessonPlanStatus;
  /** The school template version the plan was written with (O8; 0 is the built-in default). */
  templateVersion: number;
  teacherId: string;
  teacherName: string;
  teacherRole: LessonPlanAuthorRole;
  departmentId?: string;
  submittedAt?: Timestamp;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: Timestamp;
  reviewComment?: string;
  confirmedCurrentBy?: string;
  confirmedCurrentByName?: string;
  confirmedCurrentAt?: Timestamp;
  /** The files' metadata and their document ids, as lesson notes keep theirs (at most 12; LP3). */
  attachments: LessonPlanFile[];
  attachmentIds: string[];
  hasReflection: boolean;
  /** The plan it was duplicated from (LP2). */
  copiedFrom?: string;
  createdBy: string;
  createdByRole: LessonPlanAuthorRole;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type LessonPlanActivityPhase =
  | "introduction"
  | "development"
  | "closure"
  | "other";

export type LessonPlanActivity = {
  phase: LessonPlanActivityPhase;
  title: string;
  minutes: number;
  description: string;
};

export type LessonPlanAssessment = { method: string; description: string };

export type LessonPlanLink = { url: string; label?: string };

/** A link to an existing record, saved with its title (L7). */
export type LessonPlanLinkedRecord = {
  kind: "lessonNote" | "assignment" | "rubric" | "exam";
  id: string;
  title: string;
};

// institutions/{institutionId}/lessonPlans/{planId}/body/current: the sections (section 3.2).
export type LessonPlanBodyDocument = {
  objectives: string[];
  keyConcepts: string[];
  priorKnowledge: string;
  activities: LessonPlanActivity[];
  materials: string[];
  links: LessonPlanLink[];
  linked: LessonPlanLinkedRecord[];
  assessment: LessonPlanAssessment[];
  successCriteria: string;
  differentiation: { ready: string; nearReady: string; notReady: string };
  /** The homework, and optionally the assignment it is. */
  homework: { text: string; assignmentId?: string; assignmentTitle?: string };
  notes: string;
  updatedAt: Timestamp;
};

// institutions/{institutionId}/lessonPlans/{planId}/body/reflection: the author's own judgement after teaching (O2).
export type LessonPlanReflectionDocument = {
  whatWorked: string;
  whatToChange: string;
  updatedAt: Timestamp;
};
