import { useEffect, useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import { pickableTerms } from "@/lib/assignmentDates";
import { todayIso } from "@/lib/isoDate";
import { recentlyEndedTermIds } from "@/lib/lessonPlanOutdated";
import { runOnTermIds } from "@/lib/runOnTerms";
import { useSubjectEnds } from "@/lib/sessionChangesQuery";

// The terms the assignment form offers (SUBMISSION_FILES_SPEC.md S20): those not yet finished, the assignment's own
// when editing, and (SMS-157, ISSUES_AND_GAPS item 100) an ended time block's term while the chosen subject's sessions
// for the class still run past its end. The subject ends come from one query of the blocks ended in the last 120 days
// (useSubjectEnds, the same key the lesson plans' Outdated flag uses), cached 10 minutes; only in custom-mode schools,
// and none when no block ended that recently. A term that stops being offered (another subject or class was chosen)
// is cleared, so the form never keeps a term it doesn't list.

type Term = { id: string; endDate?: unknown };

export function usePickableTerms<T extends Term>(
  allTerms: readonly T[],
  ids: {
    keepTermId?: string;
    subjectId?: string;
    classId?: string;
    termId?: string;
  },
  setTerm: (name: "termId", value: string) => void,
): T[] {
  const { institutionId, institution } = useAuth();
  const today = todayIso();
  const recent = useMemo(
    () =>
      recentlyEndedTermIds(
        allTerms.map((t) => ({
          id: t.id,
          endDate: typeof t.endDate === "string" ? t.endDate : undefined,
        })),
        today,
      ),
    [allTerms, today],
  );
  const { data: ends, isLoading } = useSubjectEnds(
    institutionId,
    recent,
    institution?.calendarMode === "custom",
  );
  const { keepTermId, subjectId, classId, termId } = ids;
  const terms = useMemo(
    () =>
      pickableTerms(
        allTerms,
        today,
        keepTermId,
        runOnTermIds(ends ?? [], today, subjectId, classId),
      ),
    [allTerms, today, keepTermId, ends, subjectId, classId],
  );
  useEffect(() => {
    // Only once the lists are in: a term still loading is not one that stopped being offered.
    const known = !isLoading && allTerms.some((t) => t.id === termId);
    if (known && !terms.some((t) => t.id === termId)) setTerm("termId", "");
  }, [termId, terms, allTerms, isLoading, setTerm]);
  return terms;
}
