import {
  getDocs,
  query,
  where,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { institutionCollection } from "@/lib/paths";
import {
  splitSessionDocs,
  type SessionChange,
  type SubjectEnd,
} from "@/lib/sessions";

// Session changes and subject-end docs (SESSION_CHANGES_SPEC.md, section 5) for one term, subject or class: for the
// block-date checks, which must not strand a change, and for the deletes, since Firestore doesn't cascade. One query,
// on a single field, so no index; it costs the docs returned (at least one read).

export type SessionDocs = {
  changes: SessionChange[];
  ends: SubjectEnd[];
  refs: DocumentReference[];
};

export async function sessionDocsWhere(
  institutionId: string,
  field: "termId" | "subjectId" | "classId",
  value: string,
): Promise<SessionDocs> {
  const snap = await getDocs(
    query(
      institutionCollection(institutionId, "sessionChanges"),
      where(field, "==", value),
    ),
  );
  return {
    ...splitSessionDocs(snap.docs.map((d) => ({ id: d.id, data: d.data() }))),
    refs: snap.docs.map((d) => d.ref),
  };
}

/** The changes moved or added to a date, school-wide (one single-field query): for the offline prefetch. */
export async function sessionChangesMovedTo(
  institutionId: string,
  date: string,
): Promise<SessionChange[]> {
  const snap = await getDocs(
    query(
      institutionCollection(institutionId, "sessionChanges"),
      where("newDate", "==", date),
    ),
  );
  return splitSessionDocs(snap.docs.map((d) => ({ id: d.id, data: d.data() })))
    .changes;
}

/**
 * A class's session docs of one term (SC29: the class is moving to another term): its changes there, counted for the
 * Class form's warning, and every ref to delete, the subject-end docs included. One `classId ==` query, so no index.
 */
export async function classTermSessionDocs(
  institutionId: string,
  classId: string,
  termId: string,
): Promise<{ changeCount: number; refs: DocumentReference[] }> {
  const snap = await getDocs(
    query(
      institutionCollection(institutionId, "sessionChanges"),
      where("classId", "==", classId),
    ),
  );
  const inTerm = snap.docs.filter((d) => d.data().termId === termId);
  return {
    changeCount: inTerm.filter((d) => d.data().kind !== "end").length,
    refs: inTerm.map((d) => d.ref),
  };
}

/** Clean-up deletes per batch: each reads up to three docs in the rules (subject, class, term), and a batch may read 20. */
const CLEAN_UP_BATCH = 6;

/**
 * Deletes the session docs of a subject, class or term **after** that record's own batch: the rules allow a clean-up
 * delete once the record is gone (SESSION_CHANGES_SPEC.md 5.3), in batches of six. If one fails, the leftovers name a
 * record that no longer exists, and the engine skips them.
 */
export async function deleteSessionDocs(
  refs: DocumentReference[],
): Promise<void> {
  for (let i = 0; i < refs.length; i += CLEAN_UP_BATCH) {
    const batch = writeBatch(db);
    refs.slice(i, i + CLEAN_UP_BATCH).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}
