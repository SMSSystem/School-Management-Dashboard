// Which subject registers the background prefetch reads today (prefetchRegisters.ts). No Firebase import, so node
// tests can import it.

import type { SubjectDocument } from "@/types/institution";
import { mayMeetOn, type SessionChange } from "@/lib/sessions";

/**
 * The (subject, class) pairs to read: today's possible sessions, of subjects taught to named classes. `mayMeetOn` reads
 * no calendar, so days off and the fortnight are not checked: at worst one extra register is read. A session moved or
 * added to today (SESSION_CHANGES_SPEC.md, section 7) adds its pair when the subject is among these and still teaches
 * that class; a session postponed from today stays in, at the cost of one read.
 */
export function todaysSubjectClasses(
  subjects: (SubjectDocument & { id: string })[],
  dateISO: string,
  movedToday: SessionChange[] = [],
) {
  const named = subjects.filter((s) => s.classScope === "class");
  const pairs = named
    .filter((s) => mayMeetOn(s, dateISO))
    .flatMap((s) =>
      s.classIds.map((classId) => ({ subjectId: s.id, classId })),
    );
  const seen = new Set(pairs.map((p) => `${p.subjectId}_${p.classId}`));
  for (const c of movedToday) {
    const key = `${c.subjectId}_${c.classId}`;
    const teaches = named.some(
      (s) => s.id === c.subjectId && s.classIds.includes(c.classId),
    );
    if (
      c.kind === "cancelled" ||
      c.newDate !== dateISO ||
      !teaches ||
      seen.has(key)
    )
      continue;
    seen.add(key);
    pairs.push({ subjectId: c.subjectId, classId: c.classId });
  }
  return pairs;
}

export interface SeniorTeacherProfile {
  assignedClassId: string | null;
  assignedClassName: string | null;
}

/** The working copy of a senior teacher's homeroom, so the General register finds the class offline. */
export const homeroomCopyName = (uid: string) => `homeroom:${uid}`;

export function homeroomOf(
  data: Record<string, unknown> | undefined,
): SeniorTeacherProfile {
  return {
    assignedClassId:
      typeof data?.assignedClassId === "string" ? data.assignedClassId : null,
    assignedClassName:
      typeof data?.assignedClassName === "string"
        ? data.assignedClassName
        : null,
  };
}
