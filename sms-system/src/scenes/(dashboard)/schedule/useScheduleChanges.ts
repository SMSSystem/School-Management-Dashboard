import { useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import { DATA_MODE } from "@/lib/data";
import { useSessionChanges } from "@/lib/sessionChangesQuery";
import { withMovedSessions } from "@/lib/schedule/scheduleCalendar";
import type { CalendarInput } from "@/lib/schedule/weekSchedule";
import type { SessionChange } from "@/lib/sessions/types";

const NONE: SessionChange[] = [];

/**
 * The session changes the Schedule page and the dashboards' week lay on their slots (SESSION_CHANGES_SPEC.md,
 * section 7): one cached query of the calendar's terms (sessionChangesQuery.ts, 10 minutes, shared by every page
 * that asks for the same terms), and the calendar with `movedUntil` set from the shown classes' changes.
 *
 * `classIds`: the classes shown (a class's week, a student's classes), or null for a teacher's week, whose classes are
 * known only from its slots; there, any change of the terms lets the arrows go on, and a week with nothing of the
 * teacher's shows as empty.
 */
export function useScheduleChanges(
  calendar: CalendarInput,
  classIds: string[] | null,
) {
  const { institutionId } = useAuth();
  const live = DATA_MODE === "live" && !!institutionId && institutionId !== "*";
  const termIds = useMemo(() => calendar.terms.map((t) => t.id), [calendar]);
  const query = useSessionChanges(live ? institutionId : null, termIds);
  const changes = query.data?.changes ?? NONE;
  const classKey = classIds?.join(",") ?? null;
  const shown = useMemo(() => {
    if (classKey === null) return changes;
    const ids = new Set(classKey.split(","));
    return changes.filter((c) => ids.has(c.classId));
  }, [changes, classKey]);
  const withMoved = useMemo(
    () => withMovedSessions(calendar, shown),
    [calendar, shown],
  );
  return { changes: shown, calendar: withMoved, loading: query.isLoading };
}
