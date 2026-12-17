import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import {
  collectionGroup,
  getCountFromServer,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { DATA_MODE } from "@/lib/data";
import { db } from "@/lib/firebase";
import { institutionCollection } from "@/lib/paths";
import { COUNT_STALE_MS } from "@/lib/queryPolicies";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import {
  useUngradedCounts,
  UNGRADED_SCHOOL_COUNT_ROOT,
} from "@/hooks/useUngradedCounts";
import {
  endingTerms,
  UNGRADED_STATUSES,
  type EndingTerm,
} from "@/lib/ungradedReminder";

// The ungraded-work reminder on Home (SUBMISSION_FILES_SPEC.md S28, section 8.1, PR E4b). The terms come from the
// cached terms query, so nothing at all is read unless a term is in its last 14 days. Then, for each such term:
//  - a regular teacher: their assignments in it (teacherId and termId, two equality filters, which single-field index
//    merging serves), and one count() each, shared with the Assignments list's badges;
//  - a senior teacher: the same over their own assignments and their department's regular teachers' (the list
//    page's two queries, plus the term);
//  - an institution admin: one collection-group count() of the school's ungraded submissions in that term (index on
//    institutionId, termId, status; the rules admit admins only), and one of its groups' submissions (PR W2a, GW22:
//    a group's work counts once).
// Everything is kept five minutes (COUNT_STALE_MS) and not persisted. A super_admin's institutionId is "*", so their
// platform Home never shows it; spectators, students and parents never do (owner, 2026-12-14).

const HOME_ASSIGNMENTS_ROOT = "ungradedHomeAssignments";

export type HomeAssignment = { id: string; title: string; group?: boolean };

export type HomeUngradedTerm = {
  term: EndingTerm;
  /** Ungraded pieces of work in this term (the sum for teachers, the school's count for admins). */
  total: number;
  /** Teachers only: the term's assignments that have ungraded work, and each one's count. */
  assignments: HomeAssignment[] | null;
  counts: Record<string, number | undefined>;
};

type Kind = "teacher" | "senior" | "admin" | null;

function kindOf(role: string | null): Kind {
  if (role === "regular_teacher") return "teacher";
  if (role === "senior_teacher") return "senior";
  if (role === "institution_admin") return "admin";
  return null;
}

async function fetchTermAssignments(
  institutionId: string,
  termId: string,
  uid: string,
  departmentId: string | null,
  senior: boolean,
): Promise<HomeAssignment[]> {
  const col = institutionCollection(institutionId, "assignments");
  const queries = [
    query(col, where("teacherId", "==", uid), where("termId", "==", termId)),
  ];
  if (senior && departmentId) {
    queries.push(
      query(
        col,
        where("departmentId", "==", departmentId),
        where("teacherRole", "==", "regular_teacher"),
        where("termId", "==", termId),
      ),
    );
  }
  const snaps = await Promise.all(queries.map((q) => getDocs(q)));
  const byId = new Map<string, HomeAssignment>();
  for (const snap of snaps)
    for (const d of snap.docs)
      // A draft has no submissions, so it is not counted.
      if (d.data().status === "published")
        byId.set(d.id, {
          id: d.id,
          title: String(d.data().title ?? "Assignment"),
          ...(d.data().groupWork ? { group: true } : {}),
        });
  return [...byId.values()];
}

async function countSchoolUngraded(
  institutionId: string,
  termId: string,
): Promise<number> {
  const count = (collectionId: string) =>
    getCountFromServer(
      query(
        collectionGroup(db, collectionId),
        where("institutionId", "==", institutionId),
        where("termId", "==", termId),
        where("status", "in", [...UNGRADED_STATUSES]),
      ),
    ).then((snap) => snap.data().count);
  // A failed group count (say, its index still building) counts no groups rather than hiding the students' count.
  const [students, groups] = await Promise.all([
    count("submissions"),
    count("groupSubmissions").catch((err) => {
      console.warn("Group submissions count failed; counting none", err);
      return 0;
    }),
  ]);
  return students + groups;
}

/** One entry per term in its last 14 days that has ungraded work, for the signed-in person's Home. */
export function useHomeUngraded(): { kind: Kind; terms: HomeUngradedTerm[] } {
  const { role, institutionId, user, departmentId } = useAuth();
  const [nowMs] = useState(() => Date.now());
  const kind = kindOf(role);
  const live =
    DATA_MODE === "live" &&
    !!institutionId &&
    institutionId !== "*" &&
    !!user &&
    kind !== null;
  const { data: terms } = useInstitutionTerms();
  const ending = live ? endingTerms(terms, nowMs) : [];
  const teacherLike = kind === "teacher" || kind === "senior";

  const assignmentResults = useQueries({
    queries: (teacherLike ? ending : []).map((t) => ({
      queryKey: [
        HOME_ASSIGNMENTS_ROOT,
        institutionId,
        user?.uid,
        kind,
        departmentId,
        t.id,
      ],
      queryFn: () =>
        fetchTermAssignments(
          institutionId as string,
          t.id,
          user?.uid as string,
          departmentId,
          kind === "senior",
        ),
      staleTime: COUNT_STALE_MS,
    })),
  });
  const termAssignments = assignmentResults.map((r) => r.data ?? []);
  const counts = useUngradedCounts(
    termAssignments.flat().map((a) => a.id),
    termAssignments
      .flat()
      .filter((a) => a.group)
      .map((a) => a.id),
  );

  const schoolResults = useQueries({
    queries: (kind === "admin" ? ending : []).map((t) => ({
      queryKey: [UNGRADED_SCHOOL_COUNT_ROOT, institutionId, t.id],
      queryFn: () => countSchoolUngraded(institutionId as string, t.id),
      staleTime: COUNT_STALE_MS,
    })),
  });

  const out: HomeUngradedTerm[] = ending.map((term, i) => {
    if (kind === "admin") {
      return {
        term,
        total: schoolResults[i]?.data ?? 0,
        assignments: null,
        counts: {},
      };
    }
    const withWork = (termAssignments[i] ?? []).filter(
      (a) => (counts[a.id] ?? 0) > 0,
    );
    const total = withWork.reduce((sum, a) => sum + (counts[a.id] ?? 0), 0);
    return { term, total, assignments: withWork, counts };
  });
  return { kind, terms: out.filter((t) => t.total > 0) };
}
