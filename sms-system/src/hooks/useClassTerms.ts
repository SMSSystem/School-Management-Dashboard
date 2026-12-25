import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { getDoc } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { DATA_MODE } from "@/lib/data";
import { institutionDoc } from "@/lib/paths";
import { REFERENCE_STALE_MS } from "@/lib/queryPolicies";
import { currentTermChanges } from "@/lib/sessions/slotChanges";
import type { SessionChange } from "@/lib/sessions/types";

/** The query key of one class's term: shared with useAttendanceTerm, so a class is read once for both. */
export function classTermKey(institutionId: string | null, classId: string) {
  return ["class", institutionId, classId] as const;
}

/** One class's `termId`, or null when the class has none or no longer exists. */
export async function fetchClassTermId(
  institutionId: string,
  classId: string,
): Promise<string | null> {
  const snap = await getDoc(institutionDoc(institutionId, "classes", classId));
  return (snap.data()?.termId as string | undefined) ?? null;
}

/**
 * Each class's current term, for keeping only the session changes of that term (SC29, `currentTermChanges` in
 * lib/sessions/slotChanges.ts). One cached document read per class (10 minutes, kept across reloads), asked only for
 * the classes that have changes, so a page without changes reads nothing. Gives undefined while a class loads and
 * outside live mode.
 */
function useClassTerms(
  classIds: string[],
): (classId: string) => string | null | undefined {
  const { institutionId } = useAuth();
  const live = DATA_MODE === "live" && !!institutionId && institutionId !== "*";
  const ids = useMemo(() => [...new Set(classIds)].sort(), [classIds]);
  const results = useQueries({
    queries: ids.map((classId) => ({
      queryKey: classTermKey(institutionId, classId),
      queryFn: () => fetchClassTermId(institutionId as string, classId),
      enabled: live,
      staleTime: REFERENCE_STALE_MS,
    })),
  });
  const key = ids
    .map((id, i) => {
      const term = results[i]?.data;
      return `${id}=${term === undefined ? "?" : (term ?? "")}`;
    })
    .join(",");
  // Rebuilt only when a term arrives, so the callers' memos hold.
  return useMemo(() => {
    const terms = new Map<string, string | null | undefined>();
    for (const pair of key ? key.split(",") : []) {
      const [id, term] = pair.split("=");
      terms.set(id, term === "?" ? undefined : term || null);
    }
    return (classId: string) => terms.get(classId);
  }, [key]);
}

/**
 * The session changes a page shows (Home, the Schedule, the dashboards' week): those of the shown terms, then only
 * those of each class's current term (SC29). The classes' terms are read only for the classes left with changes.
 */
export function useShownChanges(
  read: SessionChange[],
  termIds: string[],
): SessionChange[] {
  const termKey = [...termIds].sort().join(",");
  const inTerms = useMemo(() => {
    const terms = new Set(termKey.split(","));
    return read.filter((c) => terms.has(c.termId));
  }, [read, termKey]);
  const changedClasses = useMemo(
    () => inTerms.map((c) => c.classId),
    [inTerms],
  );
  const termOf = useClassTerms(changedClasses);
  return useMemo(() => currentTermChanges(inTerms, termOf), [inTerms, termOf]);
}
