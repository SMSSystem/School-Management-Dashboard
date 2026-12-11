import { describe, expect, it } from 'vitest';
import { countOverdueRegisters, type OverdueInput, type OverdueScope } from '../overdueRegisterLogic';
import type { NonSchoolDayDocument, SubjectDocument } from '../firebase';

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
