// Lesson plans for the Blue Mountain Primary School demo (scripts/seed-demo-primary-school.mjs; the document shapes are
// docs/miscellaneous-specs/LESSON_PLANS_FEATURE_SPEC.md section 7). Pure, like seedDemoPrimaryLogic.mjs: everything
// is a function of (institutionId, through), and each phase only grows at its end as `through` moves later.
//
// One plan per class and Term 1 week for the four core subjects, by the class's subject teacher, on the week's lesson
// note topic, linking that note and, in the week the class's assignment is posted, the assignment (as the homework)
// and its rubric. Most plans were reviewed by the department's senior teacher before the week began; a few were
// returned first; week 15 leaves some submitted, returned or in draft. About a third carry the author's reflection.
// The principal confirms all but 10 Term 1 plans as still current on 21 Dec (a separate update phase), and a few
// teachers have started Easter Term week 1 drafts over the break. No files, web links or audit entries.
import {
  CLASSES,
  CONTENT_TERM,
  TERMS,
  addDays,
  buildAssignments,
  buildLessonNotes,
  buildRubrics,
  dayOfWeek,
  rng,
  schoolDays,
  termId,
  teacherForClass,
  toISO,
} from './seedDemoPrimaryLogic.mjs';
import { LANGUAGE_ARTS, LANGUAGE_ARTS_TERM2 } from './seedDemoLessonPlanLanguageArts.mjs';
import { MATHEMATICS, MATHEMATICS_TERM2 } from './seedDemoLessonPlanMathematics.mjs';
import { SCIENCE, SCIENCE_TERM2 } from './seedDemoLessonPlanScience.mjs';
import { SOCIAL_STUDIES, SOCIAL_STUDIES_TERM2 } from './seedDemoLessonPlanSocialStudies.mjs';

const CONTENT = { 'Language Arts': LANGUAGE_ARTS, Mathematics: MATHEMATICS, Science: SCIENCE, 'Social Studies': SOCIAL_STUDIES };
const TERM2_CONTENT = {
  'Language Arts': LANGUAGE_ARTS_TERM2,
  Mathematics: MATHEMATICS_TERM2,
  Science: SCIENCE_TERM2,
  'Social Studies': SOCIAL_STUDIES_TERM2,
};

/** The subjects that get plans: the four with weekly lesson notes. */
export const PLAN_SUBJECTS = Object.keys(CONTENT);
/** Term 1 weeks: 7 Sep to 18 Dec. */
export const WEEK_COUNT = 15;
/** The lesson notes call weeks 12-15 "Revision"; the plans name what each of those weeks does. */
const LATE_WEEKS = ['Revision 1', 'Revision 2', 'Term Exam Week', 'Exam Review'];
const FIRST_LATE_WEEK = WEEK_COUNT - LATE_WEEKS.length + 1;
const SLOT_MINUTES = 45;

export const LESSON_PLAN_PHASES = ['lessonPlans', 'lessonPlanConfirmations'];
/** The day the principal confirms the ended term's plans as still current, and how many she leaves outdated. */
export const CONFIRMED_ON = '2026-12-21';
export const UNCONFIRMED_COUNT = 10;
const RETURNED_FIRST_SHARE = 0.07;
const REFLECTION_SHARE = 0.33;

/** Week 15 (14-18 Dec): plans still open when the term ended, by subject and class. */
export const OPEN_PLANS = {
  submitted: [
    ['Language Arts', 'class_g1B'], ['Language Arts', 'class_g2A'], ['Language Arts', 'class_g3A'], ['Social Studies', 'class_g1B'],
    ['Mathematics', 'class_g1A'], ['Mathematics', 'class_g3B'], ['Science', 'class_g2A'], ['Social Studies', 'class_g4A'],
  ],
  returned: [['Language Arts', 'class_g4A'], ['Mathematics', 'class_g5A'], ['Science', 'class_g6B']],
  draft: [['Mathematics', 'class_g6A'], ['Science', 'class_g3B'], ['Social Studies', 'class_g5A']],
};

/** Easter Term week 1 drafts started over the break: the demo regular teacher's four classes and one or two each for the other authors. */
export const TERM2_DRAFTS = [
  ['Language Arts', 'class_g1A'], ['Language Arts', 'class_g2B'], ['Language Arts', 'class_g4A'], ['Language Arts', 'class_g5B'],
  ['Language Arts', 'class_g1B'], ['Language Arts', 'class_g2A'], ['Mathematics', 'class_g1A'], ['Mathematics', 'class_g1B'],
  ['Mathematics', 'class_g2A'], ['Science', 'class_g1A'], ['Science', 'class_g1B'], ['Social Studies', 'class_g1A'],
  ['Social Studies', 'class_g1B'],
];
const TERM2_DRAFT_DAYS = ['2026-12-18', '2026-12-21', '2026-12-22'];

const MINUTE_PATTERNS = [[5, 30, 10], [10, 25, 10], [5, 30, 5], [10, 25, 5], [8, 27, 10]];
const PHASES = ['introduction', 'development', 'closure'];
const DAY_SHORT = { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri' };

const REVIEW_NOTES = [
  'Good plan; the timings fit the period well.',
  'Clear objectives, well matched to the class.',
  'Nice use of the Ready, Near Ready and Not Ready groups.',
  'Approved. Please share the worksheet with the department.',
];
const RETURN_COMMENTS = [
  'Please add timings to each activity so the lesson fits the 45-minute period.',
  'The objectives need to be measurable: start each one with an action verb.',
  'Add how you will support the Not Ready group during the group task.',
  'Please say how you will check understanding before the closure.',
];
const AFTER_RETURN_NOTES = ['Thanks for the changes; approved.', 'Much clearer now. Approved.', 'Good revisions, approved.'];
const WHAT_WORKED = [
  (p) => `The "${p.firstActivity}" opening got everyone talking, and most students met the success criteria.`,
  (p) => `Group work went well: the pairs helped each other and the Near Ready group managed with the support materials.`,
  (p) => `Students enjoyed this week's work on "${p.topic}"; the exit task showed most understood the main idea.`,
  (p) => `The hands-on task held their attention, and the closure showed clear progress ${p.count > 1 ? 'across the week' : 'by the end of the lesson'}.`,
];
// Each list keeps its length and order: the picks come from the plan's seeded draws, so only the wording may change.
const WHAT_TO_CHANGE = [
  (p) => `Leave more time for the closure; ${p.count > 1 ? 'we ran over on two days' : 'we ran past the end of the period'}.`,
  (p) => `Have enough of the materials ready (${p.material}): groups had to share and lost time.`,
  () => 'Start with the Not Ready group next time; they needed more modelling before working on their own.',
  () => 'Give the Ready group the extension task earlier; some finished quickly and waited.',
];
const NOTES = [
  (p) =>
    p.count === 1
      ? `Covers the week's one ${p.subject} period; the closure sets up next week's lesson.`
      : `Covers the week's ${p.count} ${p.subject} periods; the development task carries over between periods.`,
  () => 'Seat the Not Ready group near the board, and check in with them first.',
  () => 'Photocopies requested from the office on Thursday.',
];

const pad = (n, width) => String(n).padStart(width, '0');
const at = (iso, time) => new Date(`${iso}T${time}Z`);
const deptId = (key) => `dept_${key}`;
const inst = (institutionId, ...parts) => `institutions/${institutionId}/${parts.join('/')}`;
const pickFrom = (r, list) => list[Math.floor(r() * list.length)];
const split = (row) => {
  const [first, ...rest] = row.split('|');
  return [first, rest.join('|')];
};
const shortDate = (iso) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(at(iso, '12:00:00'));
const lastOf = (dates) => dates.reduce((a, b) => (a > b ? a : b));

export const lessonPlanId = (subjId, clsId, week) => `lp_${subjId}_${clsId}_w${pad(week, 2)}`;
export const term2PlanId = (subjId, clsId) => `lp_${subjId}_${clsId}_t2w01`;

/** The plan's timetable slot label, as src/lib/lessonPlanDates.ts slotLabel writes it ("Mon, Wed 08:30–09:15 · Grade 4A"). */
export function demoSlotLabel(subject, cls) {
  const [h, m] = subject.time.split(':').map(Number);
  const end = h * 60 + m + SLOT_MINUTES;
  const endText = `${pad(Math.floor(end / 60) % 24, 2)}:${pad(end % 60, 2)}`;
  return `${subject.days.map((d) => DAY_SHORT[d]).join(', ')} ${subject.time}–${endText} · ${cls.name}`.slice(0, 80);
}

/** The subject's days that week (Monday `monday`) that are school days. */
function lessonDatesFor(subject, monday, isSchoolDay) {
  const dates = [];
  for (let i = 0; i < 5; i++) {
    const d = addDays(monday, i);
    if (subject.days.includes(dayOfWeek(d)) && isSchoolDay(d)) dates.push(d);
  }
  return dates;
}

/** The body sections from a content block for a class (grades 1-3 the lower band, 4-6 the upper). */
function sectionsFrom(block, grade, r) {
  const band = block.both ?? (grade <= 3 ? block.lower : block.upper);
  const minutes = pickFrom(r, MINUTE_PATTERNS);
  const [ready, nearReady, notReady] = band.diff;
  return {
    objectives: [...band.objectives],
    keyConcepts: [...(block.concepts ?? band.concepts)],
    priorKnowledge: band.prior,
    activities: band.activities.map((row, i) => {
      const [title, description] = split(row);
      return { phase: PHASES[i], title, minutes: minutes[i], description };
    }),
    materials: [...(block.materials ?? band.materials)],
    links: [],
    assessment: band.assessment.map((row) => {
      const [method, description] = split(row);
      return { method, description };
    }),
    successCriteria: band.success,
    differentiation: { ready, nearReady, notReady },
    homeworkText: band.homework,
  };
}

/** Lookups into the seed's own records: lesson notes by id, assignments by subject, class and posting week, rubric titles. */
function recordIndex(institutionId, people, subjects) {
  const notes = new Map(
    buildLessonNotes(institutionId, subjects, CONTENT_TERM.endDate).map((i) => [i.path.split('/').pop(), i.data.name]),
  );
  const assignments = new Map();
  for (const i of buildAssignments(institutionId, subjects, CONTENT_TERM.endDate)) {
    const posted = toISO(i.data.createdAt);
    const monday = addDays(posted, 1 - dayOfWeek(posted));
    assignments.set(`${i.data.subjectId}|${i.data.classId}|${monday}`, { id: i.path.split('/').pop(), posted, ...i.data });
  }
  const rubrics = new Map(buildRubrics(institutionId, people).map((i) => [i.path.split('/').pop(), i.data.title]));
  return { notes, assignments, rubrics };
}

function reviewerFor(people, author) {
  return people.seniors.find((s) => s.departmentKey === author.departmentKey);
}

/** Who wrote it and the owner fields every plan carries. */
function ownerFields(institutionId, author) {
  return {
    institutionId,
    teacherId: author.uid,
    teacherName: author.name,
    teacherRole: 'regular_teacher',
    departmentId: deptId(author.departmentKey),
    createdBy: author.uid,
    createdByRole: 'regular_teacher',
  };
}

/** What happened to a Term 1 plan and when (all times UTC; Jamaica is UTC-5). */
function timeline(status, monday, r) {
  const thu = addDays(monday, -4);
  const fri = addDays(monday, -3);
  const created = at(thu, '19:30:00');
  const submitted = at(thu, '20:30:00');
  if (status === 'draft') return { created, edited: created, last: created };
  if (status === 'submitted') return { created, submitted, edited: submitted, last: submitted };
  if (status === 'returned') {
    const reviewed = at(fri, '16:00:00');
    return { created, submitted, edited: submitted, reviewed, comment: pickFrom(r, RETURN_COMMENTS), last: reviewed };
  }
  if (r() < RETURNED_FIRST_SHARE) {
    const resubmitted = at(fri, '21:00:00');
    const reviewed = at(monday, '12:15:00');
    return { created, submitted: resubmitted, edited: resubmitted, reviewed, comment: pickFrom(r, AFTER_RETURN_NOTES), returnedFirst: true, last: reviewed };
  }
  const reviewed = at(fri, '17:00:00');
  const comment = r() < 0.25 ? pickFrom(r, REVIEW_NOTES) : undefined;
  return { created, submitted, edited: submitted, reviewed, comment, last: reviewed };
}

function openStatus(subjectName, clsId, week) {
  if (week !== WEEK_COUNT) return 'reviewed';
  for (const status of ['submitted', 'returned', 'draft']) {
    if (OPEN_PLANS[status].some(([s, c]) => s === subjectName && c === clsId)) return status;
  }
  return 'reviewed';
}

/** The plan's header: subject, class, term or block, dates and (Term 1 only) the timetable slot. */
function scopeFields(institutionId, subject, cls, term, lessonDates, week, withSlot) {
  return {
    subjectId: subject.id,
    subjectName: subject.name,
    classIds: [cls.id],
    classNames: [cls.name],
    termId: termId(institutionId, term.number),
    termName: term.name,
    lessonDates,
    firstLessonDate: lessonDates[0],
    week,
    slotIds: withSlot ? [`slot_${subject.id}_${cls.id}`] : [],
    slotLabels: withSlot ? [demoSlotLabel(subject, cls)] : [],
    templateVersion: 0,
    attachments: [],
    attachmentIds: [],
  };
}

/** The review fields a plan carries at its status. */
function reviewFields(t, reviewer) {
  return {
    ...(t.submitted ? { submittedAt: t.submitted } : {}),
    ...(t.reviewed ? { reviewedBy: reviewer.uid, reviewedByName: reviewer.name, reviewedAt: t.reviewed } : {}),
    ...(t.comment ? { reviewComment: t.comment } : {}),
  };
}

/** body/current: the sections, plus the links, homework and notes this plan has. */
function bodyFrom(sections, { linked, homework, notes, updatedAt }) {
  return {
    objectives: sections.objectives,
    keyConcepts: sections.keyConcepts,
    priorKnowledge: sections.priorKnowledge,
    activities: sections.activities,
    materials: sections.materials,
    links: [],
    linked,
    assessment: sections.assessment,
    successCriteria: sections.successCriteria,
    differentiation: sections.differentiation,
    homework,
    notes,
    updatedAt,
  };
}

/** The week's lesson note, and the class's assignment posted that week (as the homework) with its rubric. */
function linksFor(index, subject, cls, monday, noteId, homeworkText) {
  const linked = [{ kind: 'lessonNote', id: noteId, title: index.notes.get(noteId) }];
  const assignment = index.assignments.get(`${subject.id}|${cls.id}|${monday}`);
  if (!assignment) return { linked, homework: { text: homeworkText }, posted: null };
  linked.push({ kind: 'assignment', id: assignment.id, title: assignment.title });
  if (assignment.rubricId) linked.push({ kind: 'rubric', id: assignment.rubricId, title: index.rubrics.get(assignment.rubricId) });
  return {
    linked,
    homework: {
      text: `Complete "${assignment.title}", posted on ${shortDate(assignment.posted)} and due on ${shortDate(assignment.dueDate)}.`,
      assignmentId: assignment.id,
      assignmentTitle: assignment.title,
    },
    posted: assignment.posted,
  };
}

/** The topic a week's plan teaches: the lesson note's, or what each of the last four weeks does. */
const topicOf = (noteTitle, week) =>
  week < FIRST_LATE_WEEK ? noteTitle.replace(/^Week \d+: /, '') : LATE_WEEKS[week - FIRST_LATE_WEEK];

/** One Term 1 plan with its body and reflection, and the date its last event happened (when the seed writes it). */
function term1Plan(ctx, subject, cls, week) {
  const monday = addDays(CONTENT_TERM.startDate, (week - 1) * 7);
  const lessonDates = lessonDatesFor(subject, monday, ctx.isSchoolDay);
  if (lessonDates.length === 0) return null;
  const id = lessonPlanId(subject.id, cls.id, week);
  const r = rng(`lessonplan|${id}`);
  const author = teacherForClass(subject, cls);
  const noteId = `ln_${subject.id}_${cls.id}_w${pad(week, 2)}`;
  const topic = topicOf(ctx.index.notes.get(noteId), week);
  const block = CONTENT[subject.name][topic];
  const sections = sectionsFrom(block, cls.grade, r);
  const status = openStatus(subject.name, cls.id, week);
  const t = timeline(status, monday, r);
  const links = linksFor(ctx.index, subject, cls, monday, noteId, sections.homeworkText);
  const reflected = status === 'reviewed' && r() < REFLECTION_SHARE;
  const facts = { topic, firstActivity: sections.activities[0].title, material: sections.materials[0], count: lessonDates.length, subject: subject.name };
  const noteMaker = r() < 0.3 ? pickFrom(r, NOTES) : null;
  const reflection = reflected
    ? { whatWorked: pickFrom(r, WHAT_WORKED)(facts), whatToChange: pickFrom(r, WHAT_TO_CHANGE)(facts), updatedAt: at(addDays(monday, 4), '21:00:00') }
    : null;
  const dates = [toISO(t.last), reflection && toISO(reflection.updatedAt), links.posted].filter(Boolean);
  const plan = {
    ...ownerFields(ctx.institutionId, author),
    title: `${block.title ?? topic} (${cls.name})`,
    ...scopeFields(ctx.institutionId, subject, cls, CONTENT_TERM, lessonDates, week, true),
    status,
    ...reviewFields(t, reviewerFor(ctx.people, author)),
    hasReflection: reflected,
    createdAt: t.created,
    updatedAt: t.reviewed ?? t.edited,
  };
  const body = bodyFrom(sections, { linked: links.linked, homework: links.homework, notes: noteMaker ? noteMaker(facts) : '', updatedAt: t.edited });
  return { id, date: lastOf(dates), plan, body, reflection, returnedFirst: !!t.returnedFirst };
}

/** An Easter Term week 1 draft, started over the Christmas break: no slots or links yet (Term 2 has no timetable). */
function term2Draft(ctx, subject, cls, n) {
  const term = TERMS[1];
  const id = term2PlanId(subject.id, cls.id);
  const block = TERM2_CONTENT[subject.name];
  const sections = sectionsFrom(block, cls.grade, rng(`lessonplan|${id}`));
  const lessonDates = lessonDatesFor(subject, term.startDate, ctx.isSchoolDay);
  const day = TERM2_DRAFT_DAYS[n % TERM2_DRAFT_DAYS.length];
  const created = at(day, n % 2 ? '15:00:00' : '19:00:00');
  const plan = {
    ...ownerFields(ctx.institutionId, teacherForClass(subject, cls)),
    title: `${block.title} (${cls.name})`,
    ...scopeFields(ctx.institutionId, subject, cls, term, lessonDates, 1, false),
    status: 'draft',
    hasReflection: false,
    createdAt: created,
    updatedAt: created,
  };
  const body = bodyFrom(sections, { linked: [], homework: { text: sections.homeworkText }, notes: '', updatedAt: created });
  return { id, date: day, plan, body, reflection: null, returnedFirst: false };
}

function context(institutionId, people, subjects) {
  const days = new Set(schoolDays(TERMS[TERMS.length - 1].endDate));
  return { institutionId, people, subjects, index: recordIndex(institutionId, people, subjects), isSchoolDay: (d) => days.has(d) };
}

/** Every plan the demo holds once the term is over, in the order the seed writes them (by date, then id). */
export function allDemoLessonPlans(institutionId, people, subjects) {
  const ctx = context(institutionId, people, subjects);
  const plans = [];
  for (const subject of subjects.filter((s) => PLAN_SUBJECTS.includes(s.name))) {
    for (const cls of subject.classes) {
      for (let week = 1; week <= WEEK_COUNT; week++) {
        const p = term1Plan(ctx, subject, cls, week);
        if (p) plans.push(p);
      }
    }
  }
  TERM2_DRAFTS.forEach(([subjectName, clsId], n) => {
    const subject = subjects.find((s) => s.name === subjectName);
    plans.push(term2Draft(ctx, subject, CLASSES.find((c) => c.id === clsId), n));
  });
  return plans.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
}

/** The plans up to `through` as seed items: the plan, its body and its reflection. */
function buildLessonPlans(institutionId, people, subjects, through) {
  const items = [];
  for (const p of allDemoLessonPlans(institutionId, people, subjects)) {
    if (p.date > through) continue;
    const base = inst(institutionId, 'lessonPlans', p.id);
    items.push({ path: base, data: p.plan });
    items.push({ path: `${base}/body/current`, data: p.body });
    if (p.reflection) items.push({ path: `${base}/body/reflection`, data: p.reflection });
  }
  return items;
}

/**
 * The Term 1 plans the principal leaves unconfirmed: the reviewed week 15 plans with the lowest draws. Week 15 is the
 * newest Term 1 week, so all of them are in the first page the admin's list and outdated check read (100 plans).
 */
export function unconfirmedPlanIds(plans) {
  return new Set(
    plans
      .filter((p) => p.plan.termName === CONTENT_TERM.name && p.plan.status === 'reviewed' && p.plan.week === WEEK_COUNT)
      .map((p) => ({ id: p.id, draw: rng(`unconfirmed|${p.id}`)() }))
      .sort((a, b) => a.draw - b.draw)
      .slice(0, UNCONFIRMED_COUNT)
      .map((p) => p.id),
  );
}

/** On 21 Dec the principal confirms the ended term's plans as current, all but UNCONFIRMED_COUNT (updates). */
function buildLessonPlanConfirmations(institutionId, people, subjects, through) {
  if (through < CONFIRMED_ON) return [];
  const plans = allDemoLessonPlans(institutionId, people, subjects);
  const skip = unconfirmedPlanIds(plans);
  const term1 = termId(institutionId, CONTENT_TERM.number);
  return plans
    .filter((p) => p.plan.termId === term1 && !skip.has(p.id))
    .map((p) => ({
      path: inst(institutionId, 'lessonPlans', p.id),
      data: {
        confirmedCurrentBy: people.admin.uid,
        confirmedCurrentByName: people.admin.name,
        confirmedCurrentAt: at(CONFIRMED_ON, '15:30:00'),
      },
      mode: 'update',
    }))
    .sort((a, b) => (a.path < b.path ? -1 : 1));
}

/** The two lesson plan phases, by their checkpoint keys (LESSON_PLAN_PHASES). */
export function buildLessonPlanPhases(institutionId, people, subjects, through) {
  return {
    lessonPlans: buildLessonPlans(institutionId, people, subjects, through),
    lessonPlanConfirmations: buildLessonPlanConfirmations(institutionId, people, subjects, through),
  };
}
