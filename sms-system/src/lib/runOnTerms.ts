import type { SubjectEnd } from "./sessions";

// Assignments after a time block's end (SESSION_CHANGES_SPEC.md SC7; ISSUES_AND_GAPS item 100, built in SMS-157): an
// ended block's term stays on the assignment form while a subject's sessions for a class still run past its end, so new
// work can be set up to the last of them. Pure, for the tests.

/**
 * The ended terms whose subject ends are still ahead (on or after `today`): for the chosen subject and class once both
 * are picked, any subject end before that. Each term once.
 */
export function runOnTermIds(
  ends: readonly SubjectEnd[],
  today: string,
  subjectId?: string,
  classId?: string,
): string[] {
  const picked = !!subjectId && !!classId;
  return [
    ...new Set(
      ends
        .filter(
          (e) =>
            e.endDate >= today &&
            (!picked || (e.subjectId === subjectId && e.classId === classId)),
        )
        .map((e) => e.termId),
    ),
  ];
}
