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

// The session changes of a page's terms (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 10): one query per
// page per user, `where('termId', 'in', …)` on a single field (no index), cached 10 minutes. Kept out of
// PERSISTABLE_QUERY_ROOTS: the docs hold names (`createdByName`). Firestore's `in` takes at most 30 values.

const ROOT = "sessionChanges";
const MAX_IN = 30;

type TermSessionDocs = { changes: SessionChange[]; ends: SubjectEnd[] };

const EMPTY: TermSessionDocs = { changes: [], ends: [] };

async function fetchTermSessionDocs(
  institutionId: string,
  termIds: string[],
): Promise<TermSessionDocs> {
  if (termIds.length === 0) return EMPTY;
  const snap = await getDocs(
    query(
      institutionCollection(institutionId, ROOT),
      where("termId", "in", termIds.slice(0, MAX_IN)),
    ),
  );
  return splitSessionDocs(snap.docs.map((d) => ({ id: d.id, data: d.data() })));
}

/** The session changes and subject ends of the given terms. */
export function useSessionChanges(
  institutionId: string | null | undefined,
  termIds: string[],
) {
  const ids = [...new Set(termIds.filter(Boolean))].sort();
  return useQuery({
    queryKey: [ROOT, institutionId ?? "", ...ids],
    queryFn: () => fetchTermSessionDocs(institutionId as string, ids),
    enabled: !!institutionId && ids.length > 0,
    staleTime: REFERENCE_STALE_MS,
  });
}

/** After a save: every page's session changes are read again. */
export function invalidateSessionChanges(institutionId: string): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: [ROOT, institutionId] });
}
