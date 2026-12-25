import { useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useShownChanges } from "@/hooks/useClassTerms";
import { DATA_MODE } from "@/lib/data";
import {
  useClassSessionChanges,
  useSessionChanges,
} from "@/lib/sessionChangesQuery";
import { withMovedSessions } from "@/lib/schedule/scheduleCalendar";
import type { CalendarInput } from "@/lib/schedule/weekSchedule";
import type { SessionChange } from "@/lib/sessions/types";

const NONE: SessionChange[] = [];

/**
 * The session changes the Schedule page and the dashboards' week lay on their slots (SESSION_CHANGES_SPEC.md,
 * sections 7 and 10), and the calendar with `movedUntil` set from them.
 *
 * `classIds`: the classes shown (a class's week, a student's or a child's classes), read with one cached
 * `classId in` query, so a student's or parent's page costs only their classes' changes. Null for a teacher's week,
 * whose classes are known only from its slots: it reads the calendar's terms (staff only), and any change of them
 * lets the arrows go on (a week with nothing of the teacher's shows as empty). Either way only the changes of the
 * calendar's terms are kept: the class read also returns the classes' earlier terms. Then only those of each class's
 * current term (SC29: a clean-up that stopped part-way leaves the old term's; useShownChanges).
 */
export function useScheduleChanges(
  calendar: CalendarInput,
  classIds: string[] | null,
) {
  const { institutionId } = useAuth();
  const live = DATA_MODE === "live" && !!institutionId && institutionId !== "*";
  const iid = live ? institutionId : null;
  const termIds = useMemo(() => calendar.terms.map((t) => t.id), [calendar]);
  const byClass = classIds !== null;
  const byTerm = useSessionChanges(iid, byClass ? [] : termIds);
  const ofClasses = useClassSessionChanges(iid, classIds);
  const query = byClass ? ofClasses : byTerm;
  const read = query.data?.changes ?? NONE;
  const changes = useShownChanges(read, termIds);
  const withMoved = useMemo(
    () => withMovedSessions(calendar, changes),
    [calendar, changes],
  );
  return { changes, calendar: withMoved, loading: query.isLoading };
}
