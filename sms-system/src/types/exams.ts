// Exams, including the online multiple-choice exams of docs/miscellaneous-specs/EXAMS_FEATURE_SPEC.md.
// Part of what src/lib/firebase.ts re-exports, so `import { X } from '@/lib/firebase'` keeps working.
// Keep this file free of imports from firebase.ts: it holds shapes and constants, not the Firebase app.

import type { Timestamp } from 'firebase/firestore';

// ── Value type (what kind of assessment it is) ──────────────────────────────

export const EXAM_VALUE_TYPES = [
  'quiz', 'test', 'exam', 'end_of_term', 'end_of_year', 'mock', 'open_book', 'other',
] as const;

export type ExamValueType = (typeof EXAM_VALUE_TYPES)[number];

export const EXAM_VALUE_TYPE_LABELS: Record<ExamValueType, string> = {
  quiz: 'Quiz',
  test: 'Test',
  exam: 'Exam',
  end_of_term: 'End of term Exam',
  end_of_year: 'End of year Exam',
  mock: 'Mock Exam',
  open_book: 'Open Book',
  other: 'Other',
};

// ── Category (how the questions are answered) ───────────────────────────────

export const EXAM_CATEGORY_TYPES = [
  'multiple_choice', 'true_false', 'fill_in_the_blank', 'matching', 'short_answer', 'extended_response',
  'problem_solving', 'oral_performance', 'interactive', 'drag_and_drop', 'mixed', 'other',
] as const;

export type ExamCategoryType = (typeof EXAM_CATEGORY_TYPES)[number];

export const EXAM_CATEGORY_LABELS: Record<ExamCategoryType, string> = {
  multiple_choice: 'Multiple Choice',
  true_false: 'True-or-False',
  fill_in_the_blank: 'Fill-in-the-blank',
  matching: 'Matching (Corresponding Pairs)',
  short_answer: 'Short Answer',
  extended_response: 'Extended Response',
  problem_solving: 'Problem Solving / Computational',
  oral_performance: 'Oral / Performance',
  interactive: 'Interactive',
  drag_and_drop: 'Drag-and-drop',
  mixed: 'Mixed',
  other: 'Other',
};

// The category dropdown lists every category, but only these can be chosen for now; the others are shown
// disabled ("coming soon").
export const EXAM_SELECTABLE_CATEGORIES: readonly ExamCategoryType[] = ['multiple_choice'];

// ── Multiple-choice answer mode ─────────────────────────────────────────────

export const EXAM_ANSWER_MODES = ['single', 'multiple', 'both'] as const;

export type ExamAnswerMode = (typeof EXAM_ANSWER_MODES)[number];

export const EXAM_ANSWER_MODE_LABELS: Record<ExamAnswerMode, string> = {
  single: 'Single-answer',
  multiple: 'Multiple-answer',
  both: 'Both',
};

export const EXAM_ANSWER_MODE_DESCRIPTIONS: Record<ExamAnswerMode, string> = {
  single: 'Every question has exactly one correct answer.',
  multiple: 'Every question has at least two correct answers (select all that apply).',
  both: 'Some questions have one correct answer and others have several.',
};

// A single question's kind: how many options may be chosen.
export type ExamQuestionKind = 'single' | 'multiple';

// ── Status, scoring, release ────────────────────────────────────────────────

export const EXAM_STATUSES = ['draft', 'published', 'closed', 'finalized'] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];

export const EXAM_STATUS_LABELS: Record<ExamStatus, string> = {
  draft: 'Draft',
  published: 'Published',
  closed: 'Closed',
  finalized: 'Finalized',
};

export const EXAM_SCORING_MODES = ['all_or_nothing', 'partial'] as const;
export type ExamScoringMode = (typeof EXAM_SCORING_MODES)[number];

export const EXAM_SCORING_MODE_LABELS: Record<ExamScoringMode, string> = {
  all_or_nothing: 'All or nothing',
  partial: 'Partial credit',
};

export const EXAM_RELEASE_MODES = ['auto', 'scheduled', 'manual'] as const;
export type ExamReleaseMode = (typeof EXAM_RELEASE_MODES)[number];

export const EXAM_RELEASE_MODE_LABELS: Record<ExamReleaseMode, string> = {
  auto: 'As soon as graded',
  scheduled: 'At a set date and time',
  manual: 'When I press Release',
};

// ── Activity log and integrity (EXAM_IMAGES_AND_INTEGRITY_SPEC.md §9) ──────

// What a student's browser records while an exam page is open. A **leave** is the page going out of sight (`hidden`: another
// tab, window or app, a minimized window, a locked screen) or only losing focus (`blur`: another window, developer tools, a
// notification shade). A browser cannot tell a new tab from a switched tab and cannot see where the student went, so the
// kinds say "left", never "opened a tab". An **act** is a single thing that happened on the page.
export const EXAM_LEAVE_KINDS = ['hidden', 'blur'] as const;
export type ExamLeaveKind = (typeof EXAM_LEAVE_KINDS)[number];

export const EXAM_ACT_KINDS = ['fs_exit', 'fs_unavailable', 'copy', 'cut', 'print', 'menu', 'app_tab'] as const;
export type ExamActKind = (typeof EXAM_ACT_KINDS)[number];

export type ExamActivityKind = ExamLeaveKind | ExamActKind;

// In the words the teacher's report uses.
export const EXAM_ACTIVITY_KIND_LABELS: Record<ExamActivityKind, string> = {
  hidden: 'Left the page (another tab, window or app)',
  blur: 'Window lost focus',
  fs_exit: 'Left fullscreen',
  fs_unavailable: 'Fullscreen not available on this device',
  copy: 'Copy',
  cut: 'Cut',
  print: 'Print',
  menu: 'Context menu',
  app_tab: 'Another tab of this app opened',
};

// Readers meet entries written by another version of the app (the rules do not check what is inside the list), so they
// ask these before using a kind and skip an entry they do not know instead of failing.
export const isLeaveKind = (kind: unknown): kind is ExamLeaveKind => (EXAM_LEAVE_KINDS as readonly unknown[]).includes(kind);
export const isActivityKind = (kind: unknown): kind is ExamActivityKind =>
  isLeaveKind(kind) || (EXAM_ACT_KINDS as readonly unknown[]).includes(kind);

// One entry of an attempt's activity log. `t` is whole seconds since the attempt started, on the server-corrected clock
// the countdown uses. `d` belongs to leaves only: the seconds the page was away. While a leave is open each checkpoint
// saves the time so far, so for a leave that never closed it is a lower bound ("at least"); 0 or absent when no
// checkpoint or return recorded it.
export type ExamActivityEvent = {
  t: number;
  k: ExamActivityKind;
  d?: number;
};

// The preset on the Online exam section of the form. Absent on an exam means supervised.
export const EXAM_INTEGRITY_PRESETS = ['supervised', 'unsupervised'] as const;
export type ExamIntegrityPreset = (typeof EXAM_INTEGRITY_PRESETS)[number];
export const EXAM_INTEGRITY_DEFAULT: ExamIntegrityPreset = 'supervised';

export const EXAM_INTEGRITY_PRESET_LABELS: Record<ExamIntegrityPreset, string> = {
  supervised: 'Supervised',
  unsupervised: 'Unsupervised',
};

// The words of the Supervision choice on the exam form.
export const EXAM_INTEGRITY_OPTION_TEXT: Record<ExamIntegrityPreset, string> = {
  supervised: 'Supervised (in a room)',
  unsupervised: 'Unsupervised (at home)',
};

// What stays on a student's grade after Finalize deletes the attempt: the summary figures and a compact timeline.
export type ExamIntegritySummary = {
  leaves: number;
  hiddenLeaves: number;
  awaySeconds: number;
  longestAwaySeconds: number;
  acts: number;
  fastAnswers?: number;
  /** Past the preset's threshold for the exam's length: a prompt for the teacher to look, never a verdict. */
  review: boolean;
  /** At most `EXAM_LIMITS.maxTimelineEntries`: the longest spells away first, then in time order. */
  timeline: ExamActivityEvent[];
};

// ── Limits (the same numbers as firestore.rules and the spec's §3 row 15) ───

export const EXAM_LIMITS = {
  maxQuestions: 100,
  minOptions: 2,
  maxOptions: 6,
  questionTextMax: 1000,
  optionTextMax: 300,
  titleMax: 120,
  otherLabelMax: 50,
  minDurationMinutes: 5,
  maxDurationMinutes: 300,
  minCheckpointMinutes: 5,
  maxCheckpointMinutes: 15,
  defaultCheckpointMinutes: 10,
  maxExtraMinutes: 120,
  minPoints: 0.5,
  maxPoints: 100,
  pointsStep: 0.5,
  // How long after the deadline a submit is still accepted (clock and network slack).
  submitGraceSeconds: 60,
  // Students may still read the questions this long after the window closes (extra time).
  questionsReadableAfterCloseMinutes: 120,
  // A new exam's window closes this long after its duration by default.
  defaultCloseMarginMinutes: 15,
  // The activity log of one attempt, and the timeline kept on a grade (the answeredAt map is capped by maxQuestions).
  maxActivityEvents: 200,
  maxTimelineEntries: 50,
} as const;

// ── Documents ───────────────────────────────────────────────────────────────

// institutions/{institutionId}/exams/{examId}. Every exam has the schedule fields; the online fields are present
// only when `online` is true. Readable by any signed-in user of the institution, so it holds no questions and no key.
// departmentId is required by the deployed `exams` rule's isSeniorTeacherFor() check, and teacherId by its
// per-teacher edit check — see firebase-rules.md.
export type ExamDocument = {
  institutionId: string;
  termId: string;
  termName: string;
  subjectId: string;
  subjectName: string;
  classId: string;
  className: string;
  teacherId: string;
  teacherName: string;
  departmentId?: string;
  date: string;
  startTime?: string;
  duration?: number; // minutes; required for an online exam
  room?: string;
  createdBy: string;
  createdByRole: string;
  createdAt: Timestamp | string;

  // Online exam fields (EXAMS_FEATURE_SPEC.md §5.1).
  title?: string;
  valueType?: ExamValueType;
  valueTypeLabel?: string; // required when valueType is 'other'
  categoryType?: ExamCategoryType;
  answerMode?: ExamAnswerMode;
  online?: boolean;
  status?: ExamStatus;
  opensAt?: Timestamp;
  closesAt?: Timestamp;
  questionCount?: number;
  totalPoints?: number;
  /** The exam's pictures: how many packs and how many bytes (written by the save), for the budget and the publish guard. */
  imagePacks?: number;
  imageBytes?: number;
  scoringMode?: ExamScoringMode;
  autoGrade?: boolean;
  releaseMode?: ExamReleaseMode;
  releaseAt?: Timestamp | null;
  shuffle?: boolean;
  checkpointMinutes?: number;
  /** The integrity preset; absent means EXAM_INTEGRITY_DEFAULT (supervised). Set by the form with the presets. */
  integrity?: ExamIntegrityPreset;
  /** Unsupervised only: a student cannot go back to a question already left. */
  forwardOnly?: boolean;
  keyRevision?: number;
  finalizedAt?: Timestamp;
  questionStats?: Record<string, ExamQuestionStat>;
  /** Written true by Finalize once every paper is kept (EXAM_PAPER_REVIEW_SPEC.md §4.2). An exam finalized before papers has none. */
  papersKept?: boolean;
  /**
   * Students may review their own paper once their score is released and the exam is over (EXAM_PAPER_REVIEW_SPEC.md
   * R11–R14): true on every new online exam and never turned off; absent (off) on an exam from before the review.
   */
  review?: boolean;
  /**
   * Where the exam's scores go in the Gradebook (EXAMS_IN_GRADEBOOK_SPEC.md EG1, 4.1): absent means 'none'. With any
   * other mode, `gradebookColumnId` names the column in `gradebooks/{classId}_{subjectId}_{termId}`.
   */
  gradebookMode?: ExamGradebookMode;
  gradebookColumnId?: string;
  /** Its own column's weight, kept until Publish makes the column (EG3, EG20). */
  gradebookWeight?: number;
};

export type ExamGradebookMode = 'none' | 'column' | 'own_column' | 'exams_average';

// How many students answered a question and how many got it right; saved at Finalize so the difficulty table
// survives the deletion of the attempts.
export type ExamQuestionStat = { answered: number; correct: number };

export type ExamOption = { id: string; text: string };

// A question's picture (docs/miscellaneous-specs/EXAM_IMAGES_AND_INTEGRITY_SPEC.md §3.1). The question holds only this
// reference; the picture itself is in an image pack (exams/{examId}/content/images_{n}), so the questions stay small.
export type ExamQuestionImage = {
  /** The key inside its pack. */
  id: string;
  /** Which pack holds it (stable: an image keeps its pack). */
  pack: number;
  /** Pixels, so the screen can reserve the space and the page does not jump. */
  w: number;
  h: number;
  /** Size as stored, for the budget and the builder's report. */
  bytes: number;
  /** Opaque 8-bit sRGB pixels identical to the source's (spec §5). */
  exact: boolean;
  /** Text for screen readers; empty when `decorative`. */
  alt: string;
  decorative?: boolean;
};

export type ExamQuestion = {
  id: string;
  text: string;
  kind: ExamQuestionKind;
  options: ExamOption[];
  points: number;
  /** One optional picture in the question's text. */
  image?: ExamQuestionImage;
};

// exams/{examId}/content/images_{n}: several pictures as data URLs, packed up to about 800,000 characters so a student
// reads one document for many pictures. Readable only by someone who may read the questions.
/** @expected-unused -- records this Firestore document's shape */
export type ExamImagePackDocument = {
  revision: number;
  updatedAt: Timestamp;
  images: Record<string, { mime: 'image/png' | 'image/jpeg' | 'image/webp'; data: string }>;
};

// exams/{examId}/content/questions — what a student reads inside the window (no answers).
export type ExamQuestionsDocument = {
  revision: number;
  updatedAt: Timestamp;
  items: ExamQuestion[];
};

// exams/{examId}/private/key — staff only. questionId -> the correct option ids.
export type ExamKeyAnswers = Record<string, string[]>;

export type ExamKeyDocument = {
  revision: number;
  updatedAt: Timestamp;
  updatedBy: string;
  answers: ExamKeyAnswers;
};

// A student's own order: question ids, and for each question its option ids. Worked out from the attempt's `seed`
// (lib/examShuffle.ts orderFromSeed); it is not stored.
export type ExamOrder = {
  questions: string[];
  options: Record<string, string[]>;
};

// exams/{examId}/attempts/{studentUid}
export type ExamAttemptStatus = 'in_progress' | 'submitted';
export type ExamSubmitReason = 'student' | 'timeout' | 'expired';

export type ExamAttemptDocument = {
  institutionId: string;
  studentId: string;
  studentName: string;
  classId: string;
  status: ExamAttemptStatus;
  startedAt: Timestamp;
  deadlineAt: Timestamp;
  extraMinutes: number;
  /** A short random string (8 to 64 characters) the student's order of questions and options is worked out from. */
  seed: string;
  answers: Record<string, string[]>;
  flags: string[];
  tabSwitches: number;
  /** When the exam page was left and what else happened on it, saved with each checkpoint; at most maxActivityEvents and never shorter than before. */
  events?: ExamActivityEvent[];
  /** Question id -> seconds since the start of its latest answer; at most one key per question. */
  answeredAt?: Record<string, number>;
  lastSavedAt: Timestamp;
  submittedAt?: Timestamp;
  submitReason?: ExamSubmitReason;
};

// exams/{examId}/grades/{studentUid} — the only place a student or parent reads a score, and only once
// releaseAt has passed.
export type ExamGradeDocument = {
  institutionId: string;
  studentId: string;
  studentName: string;
  classId: string;
  score: number;
  maxScore: number;
  method: 'auto' | 'manual';
  manualReason?: string;
  comment?: string;
  gradedBy: string;
  gradedByName: string;
  gradedAt: Timestamp;
  keyRevision: number;
  releaseAt: Timestamp | null;
  resultSynced: boolean;
  // Copied from the attempt when it is graded, so the results table keeps them after Finalize deletes the attempt.
  // A score entered for a student who never started has none.
  tabSwitches?: number;
  submittedAt?: Timestamp;
  submitReason?: ExamSubmitReason;
  // The activity summary and compact timeline, copied with the fields above so the report survives Finalize.
  integrity?: ExamIntegritySummary;
};

// exams/{examId}/papers/{studentUid} — one student's paper (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §4.1):
// what they chose and the result of each question, kept after Finalize deletes the attempt. Read by exam staff and
// spectators; never by a parent.
export type ExamQuestionResult = 'correct' | 'incorrect' | 'unanswered' | 'unmarked';

export type ExamPaperDocument = {
  institutionId: string;
  studentId: string;
  studentName: string;
  classId: string;
  /** Question id -> the option ids chosen, copied from the attempt. At most EXAM_LIMITS.maxQuestions keys. */
  answers: Record<string, string[]>;
  /** Question id -> the result, worked out with the key at keyRevision. One key per question of the exam. */
  results: Record<string, ExamQuestionResult>;
  /** True when some incorrect question earned points under partial credit. */
  partialMarks: boolean;
  keyRevision: number;
  writtenBy: string;
  writtenAt: Timestamp;
};

// exams/{examId}/accommodations/{studentUid}
/** @expected-unused -- records this Firestore document's shape */
export type ExamAccommodationDocument = {
  extraMinutes: number;
  addedBy: string;
  addedAt: Timestamp;
};
