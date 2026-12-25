// Types for seedDemoLessonPlansLogic.mjs, so the TypeScript tests can import it.
import type { Item, People, Subject } from './seedDemoPrimaryLogic.mjs';

export type DemoLessonPlan = {
  id: string;
  /** The day the plan's last step happened: the seed writes it once `through` reaches this date. */
  date: string;
  plan: Record<string, unknown>;
  body: Record<string, unknown>;
  reflection: Record<string, unknown> | null;
  returnedFirst: boolean;
};

export const PLAN_SUBJECTS: string[];
export const WEEK_COUNT: number;
export const LESSON_PLAN_PHASES: string[];
export const CONFIRMED_ON: string;
export const UNCONFIRMED_COUNT: number;
export const OPEN_PLANS: Record<'submitted' | 'returned' | 'draft', [string, string][]>;
export const TERM2_DRAFTS: [string, string][];
export function lessonPlanId(subjId: string, clsId: string, week: number): string;
export function term2PlanId(subjId: string, clsId: string): string;
export function demoSlotLabel(subject: { days: number[]; time: string }, cls: { name: string }): string;
export function allDemoLessonPlans(institutionId: string, people: People, subjects: Subject[]): DemoLessonPlan[];
export function unconfirmedPlanIds(plans: DemoLessonPlan[]): Set<string>;
export function buildLessonPlanPhases(
  institutionId: string,
  people: People,
  subjects: Subject[],
  through: string,
): { lessonPlans: Item[]; lessonPlanConfirmations: Item[] };
