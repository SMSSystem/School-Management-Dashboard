import { describe, expect, it } from 'vitest';
import rulesRaw from '../../../firestore.rules?raw';
import {
  CLASSES,
  CONTENT_TERM,
  TERMS,
  addDays,
  buildAssignments,
  buildLessonNotes,
  buildRubrics,
  dayOfWeek,
  isSafePath,
  schoolDays,
  teacherForClass,
  termId,
} from '../../../scripts/seedDemoPrimaryLogic.mjs';
import {
  CONFIRMED_ON,
  LESSON_PLAN_PHASES,
  OPEN_PLANS,
  PLAN_SUBJECTS,
  TERM2_DRAFTS,
  UNCONFIRMED_COUNT,
  WEEK_COUNT,
  allDemoLessonPlans,
  buildLessonPlanPhases,
  demoSlotLabel,
  lessonPlanId,
  term2PlanId,
  unconfirmedPlanIds,
} from '../../../scripts/seedDemoLessonPlansLogic.mjs';
import { planFormFrom, validatePlanForm } from '../lessonPlanForm';
import { lessonPlanWeek } from '../lessonPlanWeek';
import { slotLabel } from '../lessonPlanDates';
import { LESSON_PLAN_LIMITS as L } from '../lessonPlanLimits';
import type { DayKey } from '../scheduleDay';
import type { LessonPlanBodyDocument, LessonPlanDocument } from '@/types/lessonPlans';
import { ID, script, people, subjects, hasUndefined, type Doc } from './seedDemoPrimaryFixture';

// The Blue Mountain Primary School demo seed, part: lesson plans (scripts/seedDemoLessonPlansLogic.mjs). The plans must
// be ones the app itself could have written: they pass the editor's checks and the rules' key lists, and they point at
// the seed's own lesson notes, assignments, rubrics and timetable slots.

const TERM_END = CONTENT_TERM.endDate;
const TODAY = '2026-12-23';
const plans = allDemoLessonPlans(ID, people, subjects);
const term1 = plans.filter((p) => p.plan.termId === termId(ID, 1));
const term2 = plans.filter((p) => p.plan.termId === termId(ID, 2));
const P = (p: (typeof plans)[number]) => p.plan as Doc;
const B = (p: (typeof plans)[number]) => p.body as Doc;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const DAY_KEYS: Record<number, DayKey> = { 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri', 6: 'sat' };

/** A key list from a rules function: the quoted names inside `<target>.keys().<method>([...])`. */
function ruleKeys(fn: string, target: string, method: 'hasOnly' | 'hasAll'): string[] {
  const body = rulesRaw.slice(rulesRaw.indexOf(`function ${fn}()`));
  const list = new RegExp(`${target}\\.keys\\(\\)\\.${method}\\(\\[([\\s\\S]*?)\\]\\)`).exec(body)![1];
  return [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

describe('which lesson plans the demo holds', () => {
  it('has one plan per class and Term 1 week for the four core subjects, and the Easter Term drafts', () => {
    expect(PLAN_SUBJECTS).toEqual(['Language Arts', 'Mathematics', 'Science', 'Social Studies']);
    expect(term1).toHaveLength(PLAN_SUBJECTS.length * CLASSES.length * WEEK_COUNT);
    expect(term2).toHaveLength(TERM2_DRAFTS.length);
    expect(new Set(plans.map((p) => p.id)).size).toBe(plans.length);
    expect(term1.map((p) => p.id)).toContain(lessonPlanId('subject_mathematics', 'class_g3B', 7));
    expect(term2.map((p) => p.id)).toContain(term2PlanId('subject_language-arts', 'class_g4A'));
  });

  it('mixes statuses as a real term would: mostly reviewed, a few still open in week 15, drafts for next term', () => {
    const count = (status: string, list = term1) => list.filter((p) => P(p).status === status).length;
    expect(count('submitted')).toBe(OPEN_PLANS.submitted.length);
    expect(count('returned')).toBe(OPEN_PLANS.returned.length);
    expect(count('draft')).toBe(OPEN_PLANS.draft.length);
    expect(count('reviewed')).toBe(term1.length - 14);
    expect(count('draft', term2)).toBe(term2.length);
    for (const p of term1.filter((x) => P(x).status !== 'reviewed')) expect(P(p).week, p.id).toBe(WEEK_COUNT);
    const returnedFirst = term1.filter((p) => p.returnedFirst).length;
    expect(returnedFirst).toBeGreaterThan(30);
    expect(returnedFirst).toBeLessThan(80);
    const reflections = plans.filter((p) => p.reflection).length;
    expect(reflections).toBeGreaterThan(200);
    expect(reflections).toBeLessThan(280);
  });

  it('gives the sign-in senior teacher plans to review, and the sign-in regular teacher a returned plan and drafts', () => {
    const senior = people.seniors[0];
    const waiting = term1.filter((p) => P(p).status === 'submitted' && P(p).departmentId === `dept_${senior.departmentKey}`);
    expect(waiting.length).toBeGreaterThanOrEqual(3);
    const own = plans.filter((p) => P(p).teacherId === people.regulars[0].uid);
    expect(own.filter((p) => P(p).status === 'returned')).toHaveLength(1);
    expect(own.filter((p) => P(p).termId === termId(ID, 2))).toHaveLength(4);
  });
});

describe('each plan is one the app could have saved', () => {
  it('passes the editor\'s own checks', () => {
    for (const p of plans) {
      const form = planFormFrom(p.plan as unknown as LessonPlanDocument, p.body as unknown as LessonPlanBodyDocument);
      expect(validatePlanForm(form), p.id).toEqual({});
    }
  });

  it('uses only the keys the rules allow, with every key they require', () => {
    const planOnly = ruleKeys('isValidLessonPlan', 'd', 'hasOnly');
    const planAll = ruleKeys('isValidLessonPlan', 'd', 'hasAll');
    const bodyOnly = ruleKeys('isValidLessonPlanBody', 'b', 'hasOnly');
    const bodyAll = ruleKeys('isValidLessonPlanBody', 'b', 'hasAll');
    const reflectionOnly = ruleKeys('isValidLessonPlanReflection', 'r', 'hasOnly');
    expect(planOnly.length).toBeGreaterThan(30);
    for (const p of plans) {
      expect(planOnly, p.id).toEqual(expect.arrayContaining(Object.keys(p.plan)));
      expect(Object.keys(p.plan), p.id).toEqual(expect.arrayContaining(planAll));
      expect(bodyOnly, p.id).toEqual(expect.arrayContaining(Object.keys(p.body)));
      expect(Object.keys(p.body), p.id).toEqual(expect.arrayContaining(bodyAll));
      if (p.reflection) expect(Object.keys(p.reflection).sort(), p.id).toEqual([...reflectionOnly].sort());
    }
  });

  it('stays within the limits, with the week and slot labels the app works out', () => {
    for (const p of plans) {
      const plan = P(p);
      const body = B(p);
      expect(plan.title.length, p.id).toBeLessThanOrEqual(L.title);
      expect(plan.classIds).toHaveLength(1);
      expect(plan.lessonDates.length).toBeGreaterThanOrEqual(1);
      expect(plan.lessonDates.length).toBeLessThanOrEqual(L.lessonDates);
      expect(plan.firstLessonDate).toBe(plan.lessonDates[0]);
      const term = TERMS.find((t) => termId(ID, t.number) === plan.termId)!;
      expect(plan.termName).toBe(term.name);
      expect(plan.week, p.id).toBe(lessonPlanWeek(plan.firstLessonDate, term.startDate));
      expect(plan.slotLabels).toHaveLength(plan.slotIds.length);
      expect(plan.templateVersion).toBe(0);
      expect(plan.attachments).toEqual([]);
      expect(body.linked.length).toBeLessThanOrEqual(L.linked);
      const minutes = body.activities.reduce((n: number, a: Doc) => n + a.minutes, 0);
      expect(minutes, p.id).toBeLessThanOrEqual(45);
      expect(minutes).toBeGreaterThanOrEqual(35);
    }
  });

  it('labels each timetable slot exactly as the editor does', () => {
    for (const s of subjects.filter((x) => PLAN_SUBJECTS.includes(x.name))) {
      for (const cls of s.classes) {
        const expected = slotLabel({ days: s.days.map((d) => DAY_KEYS[d]), startTime: String(s.time), duration: 45, className: cls.name });
        expect(demoSlotLabel({ days: s.days, time: String(s.time) }, cls)).toBe(expected);
      }
    }
  });
});

describe('each plan fits the rest of the demo', () => {
  const notes = new Map(buildLessonNotes(ID, subjects, TERM_END).map((i) => [i.path.split('/').pop(), i.data as Doc]));
  const assignments = new Map(buildAssignments(ID, subjects, TERM_END).map((i) => [i.path.split('/').pop(), i.data as Doc]));
  const rubrics = new Map(buildRubrics(ID, people).map((i) => [i.path.split('/').pop(), i.data as Doc]));
  const days = new Set(schoolDays(TERMS[2].endDate));

  it('is by the class\'s own subject teacher, in their department, reviewed by a senior teacher of it', () => {
    for (const p of plans) {
      const plan = P(p);
      const subject = subjects.find((s) => s.id === plan.subjectId)!;
      const author = teacherForClass(subject, { id: plan.classIds[0] });
      expect(plan.teacherId, p.id).toBe(author.uid);
      expect(plan.teacherRole).toBe('regular_teacher');
      expect(plan.departmentId).toBe(`dept_${author.departmentKey}`);
      if (plan.reviewedBy) {
        const reviewer = people.seniors.find((s) => s.uid === plan.reviewedBy)!;
        expect(reviewer.departmentKey, p.id).toBe(author.departmentKey);
        expect(plan.reviewedByName).toBe(reviewer.name);
      }
    }
  });

  it('is taught on the subject\'s own school days', () => {
    for (const p of plans) {
      const subject = subjects.find((s) => s.id === P(p).subjectId)!;
      for (const d of P(p).lessonDates) {
        expect(days.has(d), `${p.id} ${d}`).toBe(true);
        expect(subject.days).toContain(dayOfWeek(d));
      }
    }
  });

  it('links that week\'s lesson note, and the class\'s assignment and rubric where one was posted that week', () => {
    let homework = 0;
    for (const p of term1) {
      const plan = P(p);
      const linked = B(p).linked as Doc[];
      const note = notes.get(linked[0].id)!;
      expect(linked[0].kind).toBe('lessonNote');
      expect(note.name, p.id).toBe(linked[0].title);
      expect(note.name).toBe(`Week ${plan.week}: ${note.name.replace(/^Week \d+: /, '')}`);
      expect([note.subjectId, note.classId]).toEqual([plan.subjectId, plan.classIds[0]]);
      expect(plan.slotIds).toEqual([`slot_${plan.subjectId}_${plan.classIds[0]}`]);
      for (const l of linked.slice(1)) {
        const source = l.kind === 'assignment' ? assignments.get(l.id) : rubrics.get(l.id);
        expect(source, `${p.id} ${l.id}`).toBeDefined();
        expect(source!.title).toBe(l.title);
      }
      const hw = B(p).homework as Doc;
      if (hw.assignmentId) {
        homework++;
        const a = assignments.get(hw.assignmentId)!;
        expect([a.subjectId, a.classId, a.title]).toEqual([plan.subjectId, plan.classIds[0], hw.assignmentTitle]);
        const monday = addDays(CONTENT_TERM.startDate, 7 * (plan.week - 1));
        expect(iso(a.createdAt) >= monday && iso(a.createdAt) <= addDays(monday, 4), p.id).toBe(true);
        expect(p.date >= iso(a.createdAt), p.id).toBe(true);
      }
    }
    // every core-subject assignment of Term 1 is some week's homework
    expect(homework).toBe([...assignments.values()].filter((a) => PLAN_SUBJECTS.includes(a.subjectName)).length);
    for (const p of term2) expect(B(p).linked).toEqual([]);
  });

  it('happens in order: written, submitted, reviewed, then reflected on, no later than its seed date', () => {
    for (const p of plans) {
      const plan = P(p);
      expect(plan.createdAt <= plan.updatedAt, p.id).toBe(true);
      if (plan.submittedAt) expect(plan.createdAt <= plan.submittedAt).toBe(true);
      if (plan.reviewedAt) {
        expect(plan.submittedAt <= plan.reviewedAt).toBe(true);
        expect(plan.updatedAt).toEqual(plan.reviewedAt);
      }
      if (plan.status === 'reviewed') expect(iso(plan.reviewedAt) <= plan.firstLessonDate, p.id).toBe(true);
      if (plan.status === 'returned') expect(plan.reviewComment.length).toBeGreaterThan(0);
      expect(plan.hasReflection).toBe(!!p.reflection);
      if (p.reflection) expect(iso(p.reflection.updatedAt as Date) >= plan.firstLessonDate, p.id).toBe(true);
      expect(p.date <= TODAY).toBe(true);
    }
  });

  it('reads naturally: names keep their capitals, and the wording fits how many periods the week has', () => {
    for (const p of plans) {
      const periods = P(p).lessonDates.length;
      // the topic and first material, lowercased, where that changes them (a text that holds one lost its capitals)
      const lowered = [P(p).title.replace(/ \([^)]*\)$/, '') as string, B(p).materials[0] as string]
        .filter((s) => s !== s.toLowerCase())
        .map((s) => s.toLowerCase());
      const texts = [B(p).notes as string, p.reflection?.whatWorked ?? '', p.reflection?.whatToChange ?? ''];
      for (const text of texts) {
        for (const s of lowered) expect(text, p.id).not.toContain(s);
        expect(text, p.id).not.toContain('from Monday');
        if (periods < 2) expect(text, p.id).not.toMatch(/two days|between periods/);
      }
    }
  });
});

describe('the seed phases', () => {
  const phases = buildLessonPlanPhases(ID, people, subjects, TODAY);

  it('writes each plan with its body and any reflection, inside the demo institution, with no undefined values', () => {
    const reflections = plans.filter((p) => p.reflection).length;
    expect(phases.lessonPlans).toHaveLength(plans.length * 2 + reflections);
    for (const i of phases.lessonPlans) {
      expect(isSafePath(i.path, ID), i.path).toBe(true);
      expect(hasUndefined(i.data), i.path).toBe(false);
    }
  });

  it('is append-only: an earlier seed date gives the start of the same list', () => {
    for (const through of ['2026-09-30', '2026-10-15', '2026-12-11']) {
      const earlier = buildLessonPlanPhases(ID, people, subjects, through);
      for (const key of LESSON_PLAN_PHASES as (keyof typeof phases)[]) {
        expect(phases[key].slice(0, earlier[key].length), `${key} ${through}`).toEqual(earlier[key]);
      }
    }
    expect(buildLessonPlanPhases(ID, people, subjects, '2026-12-20').lessonPlanConfirmations).toEqual([]);
  });

  it('confirms all but the chosen Term 1 plans on 21 Dec, changing only the three confirmation fields', () => {
    const skipped = unconfirmedPlanIds(plans);
    expect(skipped.size).toBe(UNCONFIRMED_COUNT);
    expect(phases.lessonPlanConfirmations).toHaveLength(term1.length - UNCONFIRMED_COUNT);
    // The admin's list and outdated check read the newest 100 plans by first lesson date (LESSON_PLANS_PAGE), so the
    // unconfirmed ones are week 15 plans: all of them show without "Load more".
    const newest = [...plans].sort((a, b) => P(b).firstLessonDate.localeCompare(P(a).firstLessonDate)).slice(0, 100);
    expect(newest.filter((p) => skipped.has(p.id))).toHaveLength(UNCONFIRMED_COUNT);
    for (const id of skipped) expect(P(plans.find((p) => p.id === id)!).week).toBe(WEEK_COUNT);
    for (const i of phases.lessonPlanConfirmations) {
      expect(i.mode).toBe('update');
      expect(Object.keys(i.data).sort()).toEqual(['confirmedCurrentAt', 'confirmedCurrentBy', 'confirmedCurrentByName']);
      expect(i.data.confirmedCurrentBy).toBe(people.admin.uid);
      expect(iso(i.data.confirmedCurrentAt as Date)).toBe(CONFIRMED_ON);
      expect(skipped.has(i.path.split('/').pop()!)).toBe(false);
    }
  });

  it('runs after the other dated phases in the script', () => {
    expect(script).toContain("import { LESSON_PLAN_PHASES, buildLessonPlanPhases } from './seedDemoLessonPlansLogic.mjs';");
    expect(script).toContain('...[...DATED_PHASES, ...LESSON_PLAN_PHASES].map((key) => ({');
  });
});
