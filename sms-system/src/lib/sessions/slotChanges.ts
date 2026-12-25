import { weekdayOfIso } from "@/lib/isoDate";
import type { SessionChange } from "./types";

// Session changes laid on timetable slots (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, sections 4 "Times" and
// 7): the Schedule page and the dashboards' week, and later Home's next class. A slot's lesson on a postponed or
// cancelled date is "away"; a moved or added session becomes extra meetings built from the subject and class's slots.
// No Firebase import, so node tests can use it.
//
// Slots name no subject pattern, so a change is matched to slots by subject, class AND term: a change of another term
// (a class moved to another term, SC29, until its changes are deleted) matches nothing. A postponement whose original
// weekday no slot of the subject and class meets on any more (the timetable was edited later) is stale and shows
// nothing, as the engine ignores a change whose date left the pattern. Slots without `subjectId` or `classId` (an
// older cache) never match.

/** What a slot needs for its changes to be found. */
export type ChangeSlot = {
  termId: string;
  subjectId?: string;
  classId?: string;
  days?: string[];
  startTime?: string;
  duration: number;
};

/** A moved or added session, as one meeting on one slot's card. */
export type ExtraMeeting<S extends ChangeSlot> = {
  slot: S;
  date: string;
  startTime: string;
  duration: number;
  kind: "moved" | "added";
  change: SessionChange;
};

export type SlotChanges<S extends ChangeSlot> = {
  /** The postponement or cancellation that took this slot's lesson on `date` away, or null. */
  awayOn: (slot: S, date: string) => SessionChange | null;
  /** The moved and added meetings from `from` to `to` (inclusive), by date then start time. */
  meetings: ExtraMeeting<S>[];
};

const SLOT_DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const WEEK_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat"];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const keyOf = (subjectId: string, classId: string, termId: string) =>
  `${subjectId}|${classId}|${termId}`;

const slotKey = (s: ChangeSlot): string | null =>
  s.subjectId && s.classId ? keyOf(s.subjectId, s.classId, s.termId) : null;

const minutes = (hhmm: string): number =>
  Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

const timed = (s: ChangeSlot): boolean => HHMM.test(s.startTime ?? "");

const byStart = (a: ChangeSlot, b: ChangeSlot) =>
  minutes(a.startTime as string) - minutes(b.startTime as string);

/** The subject and class's slots that meet on the weekday of `date`, by start time. */
function slotsOnWeekday<S extends ChangeSlot>(slots: S[], date: string): S[] {
  const day = SLOT_DAYS[weekdayOfIso(date)];
  return slots.filter((s) => (s.days ?? []).includes(day)).sort(byStart);
}

/** The subject and class's first slot of the week (Monday first, then the earliest start). */
function earliestOfWeek<S extends ChangeSlot>(slots: S[]): S | undefined {
  const firstDay = (s: ChangeSlot) =>
    Math.min(
      ...(s.days ?? []).map((d) => WEEK_ORDER.indexOf(d)).filter((i) => i >= 0),
    );
  return [...slots].sort(
    (a, b) => firstDay(a) - firstDay(b) || byStart(a, b),
  )[0];
}

/** The slots a change's meetings use, or none when the change is stale or the subject and class have no slot. */
function sourceSlots<S extends ChangeSlot>(
  change: SessionChange,
  slots: S[],
): S[] {
  if (change.kind === "added") {
    const first = earliestOfWeek(slots);
    return first ? [first] : [];
  }
  return change.originalDate ? slotsOnWeekday(slots, change.originalDate) : [];
}

function meetingsOf<S extends ChangeSlot>(
  change: SessionChange,
  slots: S[],
): ExtraMeeting<S>[] {
  const source = sourceSlots(change, slots);
  const date = change.newDate as string;
  const kind = change.kind === "added" ? "added" : "moved";
  const own =
    change.startTime && change.duration && HHMM.test(change.startTime);
  if (own) {
    if (source.length === 0) return [];
    const startTime = change.startTime as string;
    const duration = change.duration as number;
    return [{ slot: source[0], date, startTime, duration, kind, change }];
  }
  return source.map((slot) => ({
    slot,
    date,
    startTime: slot.startTime as string,
    duration: slot.duration,
    kind,
    change,
  }));
}

const isMove = (c: SessionChange) =>
  c.kind === "postponed" || c.kind === "added";
const isAway = (c: SessionChange) =>
  c.kind === "postponed" || c.kind === "cancelled";

/** The changes of these slots between two dates (inclusive). */
export function slotChanges<S extends ChangeSlot>(
  slots: S[],
  changes: SessionChange[],
  from: string,
  to: string,
): SlotChanges<S> {
  const slotsByKey = new Map<string, S[]>();
  for (const slot of slots) {
    const key = slotKey(slot);
    if (key && timed(slot))
      slotsByKey.set(key, [...(slotsByKey.get(key) ?? []), slot]);
  }
  const ownSlots = (c: SessionChange) =>
    slotsByKey.get(keyOf(c.subjectId, c.classId, c.termId)) ?? [];
  const live = changes.filter(
    (c) =>
      !(
        c.kind === "postponed" &&
        c.originalDate &&
        slotsOnWeekday(ownSlots(c), c.originalDate).length === 0
      ),
  );

  const away = new Map<string, SessionChange>();
  for (const c of live)
    if (isAway(c) && c.originalDate)
      away.set(
        `${keyOf(c.subjectId, c.classId, c.termId)}|${c.originalDate}`,
        c,
      );

  const meetings = live
    .filter(
      (c) => isMove(c) && !!c.newDate && c.newDate >= from && c.newDate <= to,
    )
    .flatMap((c) => meetingsOf(c, ownSlots(c)))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        minutes(a.startTime) - minutes(b.startTime),
    );

  return {
    awayOn: (slot, date) => {
      const key = slotKey(slot);
      return key ? (away.get(`${key}|${date}`) ?? null) : null;
    },
    meetings,
  };
}

/**
 * The latest date a moved or added session of these changes falls on, or null: how far past its block's end the
 * Schedule's week arrows may go. The caller passes only the changes of the classes it shows.
 */
export function latestMovedDate(changes: SessionChange[]): string | null {
  return changes.reduce<string | null>(
    (latest, c) =>
      isMove(c) && c.newDate && (!latest || c.newDate > latest)
        ? c.newDate
        : latest,
    null,
  );
}

/**
 * The changes whose term is still their class's term (SC29): a class moved to another term leaves its old term's
 * changes behind only when the Class form's clean-up stopped part-way, and they show nowhere. `termOf` gives the
 * class's term, null for a class that no longer exists, or undefined while it loads (the change is kept meanwhile).
 */
export function currentTermChanges(
  changes: SessionChange[],
  termOf: (classId: string) => string | null | undefined,
): SessionChange[] {
  return changes.filter((c) => {
    const term = termOf(c.classId);
    return term === undefined || term === c.termId;
  });
}
