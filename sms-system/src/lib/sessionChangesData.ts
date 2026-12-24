import {
  getDocs,
  query,
  where,
  type DocumentReference,
} from "firebase/firestore";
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
