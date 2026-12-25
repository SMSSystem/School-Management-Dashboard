import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getDoc } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { DATA_MODE } from "@/lib/data";
import { institutionDoc } from "@/lib/paths";
import { REFERENCE_STALE_MS } from "@/lib/queryPolicies";
import { subjectEndId } from "@/lib/sessions";

/** The term's dates an assignment uses: start, name and end, where the end may be the class's subject end. */
type DatedTerm = { id: string; endDate?: string };

/**
 * The class's subject end for a subject and term (SC7, SESSION_CHANGES_SPEC.md 5.2): when its sessions run past a
 * custom block's end, an assignment may be due up to it, and it is the assignment's end. One cached document read by id
 * (under the session changes' key, so a session save refreshes it), custom mode and live data only. Gives the terms
 * with the chosen term's end moved there, and that end (null when there is none).
 */
export function useSubjectEnd<T extends DatedTerm>(
  terms: readonly T[],
  ids: { subjectId?: string; classId?: string; termId?: string },
): { terms: readonly T[]; subjectEnd: string | null } {
  const { institutionId, institution } = useAuth();
  const { subjectId, classId, termId } = ids;
  const id =
    subjectId && classId && termId
      ? subjectEndId(subjectId, classId, termId)
      : null;
  const enabled =
    DATA_MODE === "live" &&
    institution?.calendarMode === "custom" &&
    !!institutionId &&
    institutionId !== "*" &&
    !!id;
  const { data } = useQuery({
    queryKey: ["sessionChanges", institutionId, "subjectEnd", id],
    queryFn: async (): Promise<string | null> => {
      const snap = await getDoc(
        institutionDoc(institutionId as string, "sessionChanges", id as string),
      );
      return (snap.data()?.endDate as string | undefined) ?? null;
    },
    enabled,
    staleTime: REFERENCE_STALE_MS,
  });
  const subjectEnd = enabled ? (data ?? null) : null;
  const dated = useMemo(
    () =>
      subjectEnd
        ? terms.map((t) =>
            t.id === termId && (!t.endDate || subjectEnd > t.endDate)
              ? { ...t, endDate: subjectEnd }
              : t,
          )
        : terms,
    [terms, termId, subjectEnd],
  );
  return { terms: dated, subjectEnd };
}
