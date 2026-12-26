import type { Role } from "@/types/people";

// Which subjects the Results page's staff query asks for (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL17). The read rule lets
// any teacher read any result (docs/bugs/KNOWN_ISSUES.md), so the page narrows a regular teacher itself: least
// privilege, as SECURITY_PRINCIPLES.md asks.

/** Firestore's cap on the values of one "in" filter. */
export const IN_FILTER_LIMIT = 30;

/**
 * The subjects to ask for: the picked one; for a regular teacher with none picked ("All my subjects"), only the
 * subjects they teach in the class, so [] means nothing to fetch; for everyone else null, every subject.
 */
export function resultsSubjectIds(
  role: Role | null,
  pickedSubjectId: string,
  ownSubjectIds: readonly string[],
): string[] | null {
  if (pickedSubjectId) return [pickedSubjectId];
  return role === "regular_teacher" ? [...ownSubjectIds] : null;
}

/** The ids in groups one "in" filter accepts; one query per group, merged by the caller. */
export function inFilterGroups(ids: readonly string[]): string[][] {
  const groups: string[][] = [];
  for (let i = 0; i < ids.length; i += IN_FILTER_LIMIT) {
    groups.push(ids.slice(i, i + IN_FILTER_LIMIT));
  }
  return groups;
}
