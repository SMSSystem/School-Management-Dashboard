import { describe, expect, it } from 'vitest';
import {
  countOverdueRegisters,
  isRegisterDay,
  overdueScopeOf,
  type OverdueCalendar,
  type OverdueInput,
  type OverdueScope,
} from '../overdueRegisterLogic';
import type { NonSchoolDayDocument, SubjectDocument } from '../firebase';
import type { SessionChange } from '../sessions';
import seniorSrc from '../../scenes/(dashboard)/senior-teacher/index.tsx?raw';
import { flat } from './sourceText';

// The overdue-register count on the admin and spectator Home pages (PUBLIC_HOLIDAYS_SPEC.md 8, V-4): school days
// only, each subject on its own meeting pattern, and in custom mode each class on its own time block.

const MONDAY = '2026-10-05';
const SATURDAY = '2026-10-10';
const TERM_START = '2026-10-05';

const holiday = (date: string): NonSchoolDayDocument =>
  ({ type: 'single', date, reason: 'National Heroes’ Day', isActive: true, source: 'public_holiday' }) as NonSchoolDayDocument;

const subject = (over: Partial<SubjectDocument & { id: string }> = {}): SubjectDocument & { id: string } =>
  ({ id: 's1', name: 'Math', classScope: 'class', classIds: ['c1'], frequency: 'weekly', sessionDayOfWeek: [1], ...over }) as SubjectDocument & {
    id: string;
  };

const scope = (nonSchoolDays: NonSchoolDayDocument[] = []): OverdueScope => ({
  termStart: TERM_START,
  schoolWeekDays: [1, 2, 3, 4, 5],
  nonSchoolDays,
});

const input = (over: Partial<OverdueInput> = {}): OverdueInput => {
  const s = scope();
  return {
    today: MONDAY,
    past15: true,
    sessionClosed: () => true,
    classIds: ['c1', 'c2'],
    subjects: [subject()],
    savedGeneral: new Set(),
    savedSubject: new Set(),
    scopeOf: () => s,
    ...over,
  };
};

describe('countOverdueRegisters', () => {
  it('counts each closed, unsaved general session and each unsaved subject register on a school day', () => {
    // 2 classes × AM/PM + Math for c1
    expect(countOverdueRegisters(input())).toBe(5);
  });

  it('leaves out saved registers and sessions whose window is still open', () => {
    const count = countOverdueRegisters(
      input({
        sessionClosed: (s) => s === 'AM',
        savedGeneral: new Set(['c1_AM']),
        savedSubject: new Set(['s1_c1']),
      }),
    );
    expect(count).toBe(1); // c2 AM
  });

  it('waits until 15:00 for subject registers', () => {
    expect(countOverdueRegisters(input({ past15: false }))).toBe(4);
  });

  it('counts nothing on a weekend', () => {
    expect(countOverdueRegisters(input({ today: SATURDAY, subjects: [subject({ sessionDayOfWeek: [6] })] }))).toBe(0);
  });

  it('counts nothing on a holiday, an observed Monday included', () => {
    const s = scope([holiday(MONDAY)]);
    expect(countOverdueRegisters(input({ scopeOf: () => s }))).toBe(0);
  });

  it('follows a fortnightly subject’s off weeks', () => {
    const fortnightly = subject({ frequency: 'fortnightly', fortnightlyOffset: 1 });
    expect(countOverdueRegisters(input({ subjects: [fortnightly] }))).toBe(4); // week 0 is an off week
  });

  it('follows a custom meeting pattern', () => {
    const onToday = subject({ frequency: 'custom', customFrequencyDays: [MONDAY], sessionDayOfWeek: [] });
    const notToday = subject({ id: 's2', frequency: 'custom', customFrequencyDays: ['2026-10-06'] });
    expect(countOverdueRegisters(input({ subjects: [onToday, notToday] }))).toBe(5);
  });

  it('counts an institution-wide subject once per class', () => {
    expect(countOverdueRegisters(input({ subjects: [subject({ classScope: 'institution', classIds: [] })] }))).toBe(6);
  });

  it('uses each class’s own time block and skips a class outside every block (custom mode)', () => {
    const open = scope();
    const closed = scope([holiday(MONDAY)]);
    const scopes: Record<string, OverdueScope> = { c1: open, c2: closed };
    const count = countOverdueRegisters(
      input({ classIds: ['c1', 'c2', 'c3'], subjects: [subject({ classIds: ['c1', 'c2', 'c3'] })], scopeOf: (id) => scopes[id] ?? null }),
    );
    expect(count).toBe(3); // c1 AM, PM and Math
  });
});

describe('countOverdueRegisters with session changes (SESSION_CHANGES_SPEC.md, section 7)', () => {
  const change = (over: Partial<SessionChange>): SessionChange => ({
    id: 'x',
    subjectId: 's1',
    classId: 'c1',
    termId: 't1',
    kind: 'postponed',
    newDate: null,
    reason: 'Trip',
    ...over,
  });
  const withChanges = (changes: SessionChange[], over: Partial<OverdueInput> = {}) =>
    countOverdueRegisters(input({ changes, termOf: () => 't1', ...over }));

  it('leaves out a session postponed or cancelled today', () => {
    expect(withChanges([change({ originalDate: MONDAY, newDate: '2026-10-12' })])).toBe(4);
    expect(withChanges([change({ kind: 'cancelled', originalDate: MONDAY })])).toBe(4);
  });

  it('counts a session moved or added to today once, even on a day its pattern skips, unless saved', () => {
    const tuesdayOnly = subject({ sessionDayOfWeek: [2] });
    const moved = change({ originalDate: '2026-10-06', newDate: MONDAY });
    expect(withChanges([moved], { subjects: [tuesdayOnly] })).toBe(5);
    expect(withChanges([change({ kind: 'added', newDate: MONDAY })])).toBe(5);
    expect(withChanges([moved], { subjects: [tuesdayOnly], savedSubject: new Set(['s1_c1']) })).toBe(4);
  });

  it('ignores a change of another term (a class moved term, SC29) and a class the subject no longer teaches', () => {
    expect(withChanges([change({ originalDate: MONDAY, termId: 'old' })])).toBe(5);
    expect(withChanges([change({ kind: 'added', newDate: MONDAY, classId: 'c2' })])).toBe(5);
  });
});

describe('overdueScopeOf', () => {
  const week = [1, 2, 3, 4, 5];
  const none: OverdueCalendar = {
    activeYear: null,
    activeTerm: null,
    nonSchoolDays: [],
    activeTimeBlocks: [],
    nonSchoolDaysByTermId: {},
  };
  const classes = [
    { id: 'c1', termId: 'blockA' },
    { id: 'c2', termId: 'blockB' },
    { id: 'c3', termId: 'ended' },
  ];

  it('gives every class the active term in academic mode', () => {
    const days = [holiday(MONDAY)];
    const scopeOf = overdueScopeOf(
      { ...none, activeYear: { schoolWeekDays: week }, activeTerm: { startDate: TERM_START }, nonSchoolDays: days },
      classes,
    );
    expect(scopeOf?.('c1')).toEqual({ termStart: TERM_START, schoolWeekDays: week, nonSchoolDays: days });
    expect(scopeOf?.('anything')).toEqual(scopeOf?.('c3'));
  });

  it('gives each class its own time block in custom mode, and none outside every block', () => {
    const daysB = [holiday(MONDAY)];
    const scopeOf = overdueScopeOf(
      {
        ...none,
        activeTimeBlocks: [
          { year: { schoolWeekDays: [6] }, term: { id: 'blockA', startDate: '2026-10-03' } },
          { year: { schoolWeekDays: week }, term: { id: 'blockB', startDate: TERM_START } },
        ],
        nonSchoolDaysByTermId: { blockB: daysB },
      },
      classes,
    );
    expect(scopeOf?.('c1')).toEqual({ termStart: '2026-10-03', schoolWeekDays: [6], nonSchoolDays: [] });
    expect(scopeOf?.('c2')).toEqual({ termStart: TERM_START, schoolWeekDays: week, nonSchoolDays: daysB });
    expect(scopeOf?.('c3')).toBeNull();
  });

  it('is null with no active term and no active block', () => {
    expect(overdueScopeOf(none, classes)).toBeNull();
    expect(overdueScopeOf({ ...none, activeYear: { schoolWeekDays: week } }, classes)).toBeNull();
  });
});

describe('isRegisterDay', () => {
  const week = [1, 2, 3, 4, 5];
  const academic: OverdueCalendar = {
    activeYear: { schoolWeekDays: week },
    activeTerm: { startDate: TERM_START },
    nonSchoolDays: [holiday('2026-10-19')],
    activeTimeBlocks: [],
    nonSchoolDaysByTermId: {},
  };
  const classes = [{ id: 'c1', termId: 'blockA' }, { id: 'c2', termId: 'ended' }];

  it('is true on a school day and false on a weekend or a holiday', () => {
    expect(isRegisterDay(academic, classes, 'c1', MONDAY)).toBe(true);
    expect(isRegisterDay(academic, classes, 'c1', SATURDAY)).toBe(false);
    expect(isRegisterDay(academic, classes, 'c1', '2026-10-19')).toBe(false);
  });

  it('uses the class’s own time block in custom mode, and is false outside every block', () => {
    const custom: OverdueCalendar = {
      ...academic,
      activeYear: null,
      activeTerm: null,
      nonSchoolDays: [],
      activeTimeBlocks: [{ year: { schoolWeekDays: [6] }, term: { id: 'blockA', startDate: '2026-10-03' } }],
    };
    expect(isRegisterDay(custom, classes, 'c1', SATURDAY)).toBe(true);
    expect(isRegisterDay(custom, classes, 'c1', MONDAY)).toBe(false);
    expect(isRegisterDay(custom, classes, 'c2', SATURDAY)).toBe(false);
  });
});

describe('senior teacher Home banner', () => {
  it('reads today\u2019s registers only on a register day of the class\u2019s own calendar', () => {
    const src = flat(seniorSrc);
    expect(src).toContain(flat("import { isRegisterDay } from '@/lib/overdueRegisterLogic';"));
    expect(src).toContain(flat('if (!isRegisterDay(calendar, classes, assignedClassId, today)) {'));
    expect(src.indexOf('isRegisterDay(calendar')).toBeLessThan(src.indexOf('"generalAttendance"'));
    expect(src).not.toContain('!activeTerm) return;');
  });
});
