import { useQuery } from "@tanstack/react-query";
import { getDocs, query, where } from "firebase/firestore";
import { institutionCollection } from "@/lib/paths";
import { queryClient } from "@/lib/queryClient";
import { REFERENCE_STALE_MS } from "@/lib/queryPolicies";
import {
  splitSessionDocs,
  type SessionChange,
  type SubjectEnd,
} from "@/lib/sessions";

// The session changes a page reads (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 10): one query per page
// per user, on a single field (no index), cached 10 minutes. Staff pages read a term's changes (`termId in`); students',
// parents' and a class's views read only their classes' changes (`classId in`), as a term's changes grow with the
// school. Kept out of PERSISTABLE_QUERY_ROOTS: the docs hold names (`createdByName`). Firestore's `in` takes at most
// 30 values.

const ROOT = "sessionChanges";
const MAX_IN = 30;

type TermSessionDocs = { changes: SessionChange[]; ends: SubjectEnd[] };

const EMPTY: TermSessionDocs = { changes: [], ends: [] };

async function fetchSessionDocs(
  institutionId: string,
  field: "termId" | "classId",
  ids: string[],
): Promise<TermSessionDocs> {
  if (ids.length === 0) return EMPTY;
  const snap = await getDocs(
    query(
      institutionCollection(institutionId, ROOT),
      where(field, "in", ids.slice(0, MAX_IN)),
    ),
  );
  return splitSessionDocs(snap.docs.map((d) => ({ id: d.id, data: d.data() })));
}

/**
 * The session changes and subject ends of the given terms. `read: false` only watches the cache, never reading (the
 * Academic Calendar's "Session changes (N)" button shows N once its list has been opened).
 */
export function useSessionChanges(
  institutionId: string | null | undefined,
  termIds: string[],
  read = true,
) {
  const ids = [...new Set(termIds.filter(Boolean))].sort();
  return useQuery({
    queryKey: [ROOT, institutionId ?? "", ...ids],
    queryFn: () => fetchSessionDocs(institutionId as string, "termId", ids),
    enabled: read && !!institutionId && ids.length > 0,
    staleTime: REFERENCE_STALE_MS,
  });
}

/** The session changes and subject ends of the given classes, every term (the caller keeps the terms it shows). */
export function useClassSessionChanges(
  institutionId: string | null | undefined,
  classIds: string[] | null,
) {
  const ids = [...new Set((classIds ?? []).filter(Boolean))].sort();
  return useQuery({
    queryKey: [ROOT, institutionId ?? "", "class", ...ids],
    queryFn: () => fetchSessionDocs(institutionId as string, "classId", ids),
    enabled: !!institutionId && classIds !== null && ids.length > 0,
    staleTime: REFERENCE_STALE_MS,
  });
}

/**
 * The subject ends (`se_` docs, kind "end") of the given terms, for the lesson plans' "term ended" flag (SC-D3): one
 * query of two equality filters, no index, cached 10 minutes; none when no term is given. Only custom-mode schools have
 * them, so `read` is off otherwise.
 */
export function useSubjectEnds(
  institutionId: string | null | undefined,
  termIds: string[],
  read: boolean,
) {
  const ids = [...new Set(termIds.filter(Boolean))].sort();
  return useQuery({
    queryKey: [ROOT, institutionId ?? "", "ends", ...ids],
    queryFn: async () => {
      const snap = await getDocs(
        query(
          institutionCollection(institutionId as string, ROOT),
          where("kind", "==", "end"),
          where("termId", "in", ids),
        ),
      );
      return splitSessionDocs(
        snap.docs.map((d) => ({ id: d.id, data: d.data() })),
      ).ends;
    },
    enabled: read && !!institutionId && institutionId !== "*" && ids.length > 0,
    staleTime: REFERENCE_STALE_MS,
  });
}

/** After a save: every page's session changes are read again. */
export function invalidateSessionChanges(institutionId: string): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: [ROOT, institutionId] });
}
