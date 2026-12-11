import type { GeneralAttendanceDocument } from '@/lib/firebase';
import { isIsoDateString } from '@/lib/isoDate';
import {
  indexNonSchoolDays,
  nonSchoolLabel,
  nonSchoolRangeOf,
  type DayOffKind,
  type NonSchoolDayLike,
  type NonSchoolRange,
} from '@/lib/nonSchoolDays';

export interface GridsheetStudent {
  uid: string;
  name: string;
  gender: 'Male' | 'Female' | null;
}

export interface GridsheetStudentRow {
  studentId: string;
  studentName: string;
  gender: 'Male' | 'Female' | null;
  monthlyPresent: Record<string, number>; // "YYYY-MM" → present session count (P + L)
  termTotal: number;
}

export interface GridsheetSessionEntry {
  date: string;         // "YYYY-MM-DD"
  session: 'AM' | 'PM';
  monthKey: string;     // "YYYY-MM"
  dayIndex: number;     // 1-based school day index within the month (0 for a day off)
  malesPresent: number;
  femalesPresent: number;
  totalPresent: number;
  // Set on the one entry for a day off that had registers saved: its marks are hidden and not counted
  // (PUBLIC_HOLIDAYS_SPEC.md 8, H6, V-5).
  dayOff?: { label: string; kind: DayOffKind };
}

export interface GridsheetData {
  studentRows: GridsheetStudentRow[];
  sessionEntries: GridsheetSessionEntry[];
  monthKeys: string[];  // sorted unique "YYYY-MM" keys
  daysOff: NonSchoolRange[]; // the term's active days off, for the PDF's "H" cells
}

export interface GridsheetPDFDayRow {
  dayNum: number;  // 1–31
  // Total sessions (M+F, AM+PM) for each month on this calendar day. null = no school that day.
  monthDayTotals: Record<string, number | null>;
  // Per-session breakdown per month. null = no attendance doc for that session.
  monthSessions: Record<string, {
    malesAM: number | null;
    malesPM: number | null;
    femalesAM: number | null;
    femalesPM: number | null;
  }>;
  malesTotal: number | null;   // day-wide Males total across all months; null if no school at all
  femalesTotal: number | null; // day-wide Females total across all months; null if no school at all
  monthDayOff: Record<string, boolean>; // true where this calendar day is a day off in that month (shown as "H")
}

/** What the PDF and the spreadsheets show in a day-off cell, and the key line under them. */
export const DAY_OFF_MARK = 'H';
export const DAY_OFF_KEY = 'H = public holiday or school closed';

function toMonthKey(dateISO: string): string {
  return dateISO.slice(0, 7);
}

/**
 * Splits the registers into those that count and, for each date now a day off, the day off: its registers count
 * for nothing and the date keeps one flagged entry (PUBLIC_HOLIDAYS_SPEC.md 8, H6, V-5).
 */
function splitDaysOff<T extends { date: string }>(
  docs: T[],
  nonSchoolDays: readonly NonSchoolDayLike[],
): { counted: T[]; dayOffEntries: GridsheetSessionEntry[] } {
  const dayOffOn = indexNonSchoolDays(nonSchoolDays);
  const hidden = new Map<string, NonSchoolRange>();
  const counted = docs.filter((d) => {
    const range = dayOffOn(d.date);
    if (range) hidden.set(d.date, range);
    return !range;
  });
  const dayOffEntries = [...hidden].map(([date, range]): GridsheetSessionEntry => ({
    date,
    session: 'AM',
    monthKey: toMonthKey(date),
    dayIndex: 0,
    malesPresent: 0,
    femalesPresent: 0,
    totalPresent: 0,
    dayOff: { label: nonSchoolLabel(range), kind: range.kind ?? 'closure' },
  }));
  return { counted, dayOffEntries };
}

/**
 * Derives the full term gridsheet from raw attendance documents and the student list.
 * P and L states both count as present. Null-gender students are included in
 * totalPresent only (not in malesPresent / femalesPresent). Registers saved on a day
 * that is now a day off (`nonSchoolDays`, active ones only) count for nothing; the day
 * keeps one flagged entry so the summary can show it as a holiday column.
 */
export function computeGridsheet(
  students: GridsheetStudent[],
  attendanceDocs: (GeneralAttendanceDocument & { id: string })[],
  nonSchoolDays: readonly NonSchoolDayLike[] = [],
): GridsheetData {
  const { counted, dayOffEntries } = splitDaysOff(attendanceDocs, nonSchoolDays);
  const studentMap = new Map(students.map(s => [s.uid, s]));

  const studentMonthly = new Map<string, Record<string, number>>();
  for (const s of students) studentMonthly.set(s.uid, {});

  const sessionCountMap = new Map<
    string,
    { malesPresent: number; femalesPresent: number; totalPresent: number }
  >();

  for (const d of counted) {
    const monthKey = toMonthKey(d.date);
    const sk = `${d.date}_${d.session}`;

    if (!sessionCountMap.has(sk)) {
      sessionCountMap.set(sk, { malesPresent: 0, femalesPresent: 0, totalPresent: 0 });
    }
    const sc = sessionCountMap.get(sk)!;

    for (const [studentId, rec] of Object.entries(d.records)) {
      if (rec.state !== 'P' && rec.state !== 'L') continue;

      if (studentMonthly.has(studentId)) {
        const monthly = studentMonthly.get(studentId)!;
        monthly[monthKey] = (monthly[monthKey] ?? 0) + 1;
      }

      sc.totalPresent++;
      const student = studentMap.get(studentId);
      if (student?.gender === 'Male') sc.malesPresent++;
      else if (student?.gender === 'Female') sc.femalesPresent++;
    }
  }

  // Build session entries in chronological order (natural sort: YYYY-MM-DD_AM < YYYY-MM-DD_PM)
  const monthDayMap = new Map<string, Map<string, number>>();
  const sessionEntries: GridsheetSessionEntry[] = [];

  for (const sk of [...sessionCountMap.keys()].sort()) {
    const [date, session] = sk.split('_') as [string, 'AM' | 'PM'];
    const monthKey = toMonthKey(date);

    if (!monthDayMap.has(monthKey)) monthDayMap.set(monthKey, new Map());
    const dayMap = monthDayMap.get(monthKey)!;
    if (!dayMap.has(date)) dayMap.set(date, dayMap.size + 1);

    sessionEntries.push({
      date,
      session,
      monthKey,
      dayIndex: dayMap.get(date)!,
      ...sessionCountMap.get(sk)!,
    });
  }

  // A day off appears only in a month that has counted registers: a month whose only registers fell on days off
  // gets no all-zero column.
  const countedMonths = new Set(sessionEntries.map((e) => e.monthKey));
  sessionEntries.push(...dayOffEntries.filter((e) => countedMonths.has(e.monthKey)));
  sessionEntries.sort((a, b) => a.date.localeCompare(b.date) || a.session.localeCompare(b.session));

  const studentRows: GridsheetStudentRow[] = students.map(s => {
    const monthly = studentMonthly.get(s.uid) ?? {};
    return {
      studentId: s.uid,
      studentName: s.name,
      gender: s.gender,
      monthlyPresent: monthly,
      termTotal: Object.values(monthly).reduce((a, b) => a + b, 0),
    };
  });

  const monthKeys = [...new Set(sessionEntries.map(e => e.monthKey))].sort();

  const daysOff = nonSchoolDays.map(nonSchoolRangeOf).filter((r): r is NonSchoolRange => r !== null);

  return { studentRows, sessionEntries, monthKeys, daysOff };
}

/**
 * Transforms GridsheetData into a 31-row calendar-day matrix for PDF rendering.
 * Each row corresponds to a calendar day (1–31). Session data is keyed by monthKey.
 * null means no attendance document existed (non-school day / weekend / holiday).
 * 0 means a document existed but zero students were present.
 */
export function computeGridsheetPDF(data: GridsheetData): GridsheetPDFDayRow[] {
  type SessionData = {
    malesAM: number | null;
    malesPM: number | null;
    femalesAM: number | null;
    femalesPM: number | null;
  };

  // Build lookup: "<monthKey>_<dayNum>" → per-session counts
  const sessionLookup = new Map<string, SessionData>();

  for (const entry of data.sessionEntries) {
    if (entry.dayOff) continue;
    const dayNum = parseInt(entry.date.slice(8), 10);
    const key = `${entry.monthKey}_${dayNum}`;
    if (!sessionLookup.has(key)) {
      sessionLookup.set(key, {
        malesAM: null, malesPM: null, femalesAM: null, femalesPM: null,
      });
    }
    const sd = sessionLookup.get(key)!;
    if (entry.session === 'AM') {
      sd.malesAM = entry.malesPresent;
      sd.femalesAM = entry.femalesPresent;
    } else {
      sd.malesPM = entry.malesPresent;
      sd.femalesPM = entry.femalesPresent;
    }
  }

  const rows: GridsheetPDFDayRow[] = [];

  for (let day = 1; day <= 31; day++) {
    const monthDayTotals: Record<string, number | null> = {};
    const monthSessions: Record<string, SessionData> = {};
    const monthDayOff: Record<string, boolean> = {};
    let malesTotal = 0;
    let femalesTotal = 0;
    let hasAnyData = false;

    for (const mk of data.monthKeys) {
      const iso = `${mk}-${String(day).padStart(2, '0')}`;
      monthDayOff[mk] = isIsoDateString(iso) && data.daysOff.some((r) => iso >= r.start && iso <= r.end);
      const sd = sessionLookup.get(`${mk}_${day}`);
      if (sd) {
        hasAnyData = true;
        const mAM = sd.malesAM ?? 0;
        const mPM = sd.malesPM ?? 0;
        const fAM = sd.femalesAM ?? 0;
        const fPM = sd.femalesPM ?? 0;
        monthDayTotals[mk] = mAM + mPM + fAM + fPM;
        monthSessions[mk] = sd;
        malesTotal += mAM + mPM;
        femalesTotal += fAM + fPM;
      } else {
        monthDayTotals[mk] = null;
        monthSessions[mk] = { malesAM: null, malesPM: null, femalesAM: null, femalesPM: null };
      }
    }

    rows.push({
      dayNum: day,
      monthDayTotals,
      monthSessions,
      malesTotal: hasAnyData ? malesTotal : null,
      femalesTotal: hasAnyData ? femalesTotal : null,
      monthDayOff,
    });
  }

  return rows;
}
