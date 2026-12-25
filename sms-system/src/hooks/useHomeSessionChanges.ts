import { useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import { DATA_MODE } from "@/lib/data";
import type { DateRange, HomeChanges, SlotLite } from "@/lib/nextClass";
import { useClassSessionChanges } from "@/lib/sessionChangesQuery";
import { latestMovedDate, slotChanges } from "@/lib/sessions/slotChanges";
import type { SessionChange } from "@/lib/sessions/types";
import { classIdsOf, type ClassMembership } from "@/lib/studentClasses";

const NONE: SessionChange[] = [];

/**
 * The session changes Home lays on a class's or student's slots (SESSION_CHANGES_SPEC.md, section 7): the next-class
 * card and the month calendar's marks. One cached `classId in` read (sessionChangesQuery.ts) with the same sorted
 * class list as the Schedule's student and parent views and the parent's week, so a page that shows several of them
 * reads once. Only the changes of the timetable's terms are kept, as on the Schedule. `window` is the date range the
 * caller lays out; null means the terms' whole extent, reaching a session moved or added past their end (the month
 * calendar). The range used comes back as `window` (null with no terms).
 */
export function useHomeSessionChanges(
  source: string | ClassMembership | null | undefined,
  slots: SlotLite[] | undefined,
  termRanges: Record<string, DateRange>,
  window: DateRange | null,
): { changes: HomeChanges | undefined; window: DateRange | null } {
  const { institutionId } = useAuth();
  const live = DATA_MODE === "live" && !!institutionId && institutionId !== "*";
  const classKey =
    typeof source === "string" ? source : classIdsOf(source ?? null).join(",");
  const classIds = useMemo(
    () => (classKey ? classKey.split(",") : []),
    [classKey],
  );
  const query = useClassSessionChanges(
    live ? institutionId : null,
    classIds.length > 0 ? classIds : null,
  );
  const read = query.data?.changes ?? NONE;
  const termKey = Object.keys(termRanges).sort().join(",");
  const changes = useMemo(() => {
    const terms = new Set(termKey.split(","));
    return read.filter((c) => terms.has(c.termId));
  }, [read, termKey]);
  const latest = latestMovedDate(changes);
  const terms = Object.values(termRanges);
  const termsStart = terms.map((r) => r.start).sort()[0];
  const termsEnd = terms
    .map((r) => r.end)
    .sort()
    .pop();
  const from = window ? window.start : termsStart;
  const to = window
    ? window.end
    : termsEnd && latest && latest > termsEnd
      ? latest
      : termsEnd;
  const laid = useMemo(
    () =>
      slots && from && to && changes.length > 0
        ? slotChanges(slots, changes, from, to)
        : undefined,
    [slots, changes, from, to],
  );
  const range = useMemo(
    () => (from && to ? { start: from, end: to } : null),
    [from, to],
  );
  return { changes: laid, window: range };
}
