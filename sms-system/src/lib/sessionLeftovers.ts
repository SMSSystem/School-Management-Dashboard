import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { buildAuditEntry } from "@/lib/auditEntry";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { sessionChangeAuditDetail } from "@/lib/sessionChangeAudit";
import { invalidateSessionChanges } from "@/lib/sessionChangesQuery";
import { savedCheckDate } from "@/lib/sessions/blockList";
import type { SessionChange, SubjectEnd } from "@/lib/sessions";

// The Academic Calendar's Session changes list (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 7, PR
// SC-D2): which postponed or cancelled sessions later got a saved register, and deleting a change that no longer
// applies (a leftover, lib/sessions/blockList.ts) with its subject-end doc and an Audit Log entry.

/**
 * The ids of the changes whose original date has a saved register: one query per subject and class (on the
 * subjectId + classId + sessionDate index), each reading only the registers found (at least one read). Admins and
 * spectators: both may read registers.
 */
export async function savedAfterChange(
  institutionId: string,
  changes: readonly SessionChange[],
): Promise<string[]> {
  const groups = new Map<
    string,
    { subjectId: string; classId: string; dates: Map<string, string[]> }
  >();
  for (const c of changes) {
    const date = savedCheckDate(c);
    if (!date) continue;
    const key = `${c.subjectId}_${c.classId}`;
    const group = groups.get(key) ?? {
      subjectId: c.subjectId,
      classId: c.classId,
      dates: new Map(),
    };
    group.dates.set(date, [...(group.dates.get(date) ?? []), c.id]);
    groups.set(key, group);
  }
  const found = await Promise.all(
    [...groups.values()].flatMap((g) =>
      chunks([...g.dates.keys()], MAX_IN).map(async (dates) => {
        const snap = await getDocs(
          query(
            institutionCollection(institutionId, "subjectAttendance"),
            where("subjectId", "==", g.subjectId),
            where("classId", "==", g.classId),
            where("sessionDate", "in", dates),
          ),
        );
        return snap.docs.flatMap(
          (d) => g.dates.get(d.data().sessionDate as string) ?? [],
        );
      }),
    ),
  );
  return found.flat();
}

const MAX_IN = 30;
const chunks = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );

/** Deletes a leftover change, the subject-end doc that names it, and records it in the Audit Log, in one batch. */
export async function deleteLeftover(p: {
  institutionId: string;
  change: SessionChange;
  ends: readonly SubjectEnd[];
  subjectName: string;
  className: string;
  why: string;
  uid: string;
  name: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(institutionDoc(p.institutionId, "sessionChanges", p.change.id));
  for (const end of p.ends.filter((e) => e.changeId === p.change.id))
    batch.delete(institutionDoc(p.institutionId, "sessionChanges", end.id));
  batch.set(
    doc(collection(db, "institutions", p.institutionId, "audit_log")),
    buildAuditEntry({
      institutionId: p.institutionId,
      eventType: "session_change",
      detail: sessionChangeAuditDetail(
        p.subjectName,
        { before: p.change, after: null },
        p.why,
      ),
      targetUid: p.change.classId,
      targetName: p.className,
      performedBy: p.uid,
      performedByName: p.name,
    }),
  );
  await batch.commit();
  await invalidateSessionChanges(p.institutionId);
}
