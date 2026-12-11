import { describe, expect, it } from 'vitest';
import { computeGridsheet, computeGridsheetPDF, type GridsheetStudent } from '../attendanceGridsheet';
import type { GeneralAttendanceDocument, NonSchoolDayDocument } from '../firebase';

// The Attendance Summary Register's numbers: registers saved on a day that is now off count for nothing, and
// the day keeps one flagged entry (PUBLIC_HOLIDAYS_SPEC.md 8, H6, V-5).

const students: GridsheetStudent[] = [
  { uid: 'a', name: 'Ann', gender: 'Female' },
  { uid: 'b', name: 'Ben', gender: 'Male' },
];

const register = (date: string, session: 'AM' | 'PM', states: Record<string, string>) =>
  ({
    id: `${date}_${session}`,
    date,
    session,
    records: Object.fromEntries(Object.entries(states).map(([uid, state]) => [uid, { state, studentName: uid }])),
  }) as unknown as GeneralAttendanceDocument & { id: string };

const labourDay = {
  type: 'single',
  date: '2026-10-19',
  reason: 'National Heroes’ Day',
  isActive: true,
  source: 'public_holiday',
} as NonSchoolDayDocument;

const docs = [
  register('2026-10-16', 'AM', { a: 'P', b: 'L' }),
  register('2026-10-16', 'PM', { a: 'P', b: 'A' }),
  register('2026-10-19', 'AM', { a: 'P', b: 'P' }),
  register('2026-10-20', 'AM', { a: 'A', b: 'P' }),
];

describe('computeGridsheet', () => {
  it('counts every register when there is no day off', () => {
    const data = computeGridsheet(students, docs);
    expect(data.studentRows.map((r) => r.termTotal)).toEqual([3, 3]);
    expect(data.sessionEntries.map((e) => e.dayIndex)).toEqual([1, 1, 2, 3]);
    expect(data.sessionEntries.some((e) => e.dayOff)).toBe(false);
    expect(data.daysOff).toEqual([]);
  });

  it('leaves out a day off’s marks and keeps one flagged entry for it', () => {
    const data = computeGridsheet(students, docs, [labourDay]);
    expect(data.studentRows.map((r) => r.termTotal)).toEqual([2, 2]);
    const dayOff = data.sessionEntries.filter((e) => e.dayOff);
    expect(dayOff).toHaveLength(1);
    expect(dayOff[0]).toMatchObject({
      date: '2026-10-19',
      totalPresent: 0,
      dayIndex: 0,
      dayOff: { label: 'Public holiday: National Heroes’ Day', kind: 'public' },
    });
    // The day after is the third school day of October, as before, and the entries stay in date order
    expect(data.sessionEntries.map((e) => [e.date, e.dayIndex])).toEqual([
      ['2026-10-16', 1],
      ['2026-10-16', 1],
      ['2026-10-19', 0],
      ['2026-10-20', 2],
    ]);
  });

  it('leaves out a month whose only registers fell on a day off', () => {
    const closure = {
      type: 'single',
      date: '2026-11-02',
      reason: 'Staff day',
      isActive: true,
      source: 'institution_specific',
    } as NonSchoolDayDocument;
    const data = computeGridsheet(students, [...docs, register('2026-11-02', 'AM', { a: 'P' })], [labourDay, closure]);
    expect(data.monthKeys).toEqual(['2026-10']);
    expect(data.sessionEntries.some((e) => e.monthKey === '2026-11')).toBe(false);
    expect(data.studentRows[0].monthlyPresent).toEqual({ '2026-10': 2 });
  });

  it('ignores a turned-off day off', () => {
    const off = { ...labourDay, isActive: false } as NonSchoolDayDocument;
    expect(computeGridsheet(students, docs, [off]).studentRows.map((r) => r.termTotal)).toEqual([3, 3]);
  });
});

describe('computeGridsheetPDF', () => {
  it('marks a day off in its month and counts nothing there', () => {
    const rows = computeGridsheetPDF(computeGridsheet(students, docs, [labourDay]));
    const day19 = rows[18];
    expect(day19.monthDayOff['2026-10']).toBe(true);
    expect(day19.monthDayTotals['2026-10']).toBeNull();
    expect(day19.malesTotal).toBeNull();
    expect(rows[19].monthDayOff['2026-10']).toBe(false);
  });

  it('never marks day 31 of a 30-day month, even inside a range', () => {
    const range = {
      type: 'range',
      startDate: '2026-11-30',
      endDate: '2026-12-02',
      reason: 'Closure',
      isActive: true,
      source: 'institution_specific',
    } as NonSchoolDayDocument;
    const rows = computeGridsheetPDF(computeGridsheet(students, [register('2026-11-02', 'AM', { a: 'P' })], [range]));
    expect(rows[29].monthDayOff['2026-11']).toBe(true);
    expect(rows[30].monthDayOff['2026-11']).toBe(false);
  });
});
