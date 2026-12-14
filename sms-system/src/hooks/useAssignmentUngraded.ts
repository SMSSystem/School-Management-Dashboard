import { useState } from "react";
import { inReminderWindow, ungradedCountScope } from "@/lib/ungradedReminder";
import { useUngradedCounts } from "@/hooks/useUngradedCounts";

// Rows are assignment documents; their termEndAt is read by ungradedReminder.ts.
type Row = { id: string };

// The Assignments list's part of the ungraded-work reminder (SUBMISSION_FILES_SPEC.md S28, section 8.1): which rows
// are counted, the counts, and the "Has ungraded work" filter. Only assignments whose term is in its last 14 days are
// counted, and only for people who grade (not spectators, students or parents).
//  - Teachers and senior teachers: every such assignment they see, one count() each.
//  - Admins: only the rows on the page shown, as their list can hold the whole school; with the filter on, every
//    such assignment, so the filter is right. That is one read per assignment in the window, every five minutes at
//    most (COUNT_STALE_MS), and only while the filter is on.
export function useAssignmentUngraded<T extends Row>({
  role,
  rows,
  pageRows,
}: {
  role: string | null;
  /** The rows after the subject filter, before this filter and paging. */
  rows: T[];
  /** Which of rows a given page shows, so admins count only those. */
  pageRows: (list: T[]) => T[];
}) {
  const [nowMs] = useState(() => Date.now());
  const [filterOn, setFilterOn] = useState(false);
  const scope = ungradedCountScope(role, filterOn);
  const inWindow =
    scope === "none" ? [] : rows.filter((a) => inReminderWindow(a, nowMs));
  const counted =
    scope === "page"
      ? pageRows(rows).filter((a) => inReminderWindow(a, nowMs))
      : inWindow;
  const counts = useUngradedCounts(counted.map((a) => a.id));
  const shown = filterOn ? rows.filter((a) => (counts[a.id] ?? 0) > 0) : rows;
  return {
    /** Each counted assignment's ungraded count. */
    counts,
    /** The rows to page through. */
    shown,
    /** Show the filter only to people who grade, while some assignment's term is in its last 14 days. */
    canFilter: inWindow.length > 0,
    /** With the filter on, the list waits for every count instead of looking empty. */
    countsLoading: filterOn && counted.some((a) => counts[a.id] === undefined),
    filterOn,
    setFilterOn,
  };
}
