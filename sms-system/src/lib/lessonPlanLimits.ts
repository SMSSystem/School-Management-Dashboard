// Lesson plans' sizes (LESSON_PLANS_FEATURE_SPEC.md sections 3.2-3.3, O3). firestore.rules repeats each list cap and
// string limit; lessonPlanRulesLimits.test.ts checks the two agree. The editor uses them for its counters and checks.

export const LESSON_PLAN_LIMITS = {
  title: 150,
  /** At most 5 classes and 10 lesson dates for now; limits that scale with the plan's span are in the BACKLOG. */
  classes: 5,
  lessonDates: 10,
  slots: 10,
  objectives: 20,
  keyConcepts: 20,
  activities: 20,
  materials: 30,
  links: 10,
  linked: 20,
  assessment: 10,
  files: 12,
  /** One item of a list (an objective, a concept, a material). */
  itemText: 300,
  /** A free-text section (prior knowledge, notes, a description). */
  longText: 2000,
  activityTitle: 150,
  activityMinutes: 600,
  reviewComment: 2000,
  linkLabel: 100,
  linkUrl: 2048,
} as const;

export const MIN_OBJECTIVES = 1;
