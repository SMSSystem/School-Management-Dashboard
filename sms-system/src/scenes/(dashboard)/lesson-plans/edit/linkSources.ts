import { useEffect, useState } from "react";
import { query, where, type Query } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { institutionCollection } from "@/lib/paths";
import { subscribeSnapshot } from "@/lib/sharedSnapshot";
import { hasAdminView } from "@/lib/roleCapabilities";
import { useLessonNotes } from "@/hooks/useLessonNotes";
import { useRubricsList } from "@/hooks/useRubricsList";
import { noteClassIds } from "@/lib/lessonNoteClasses";
import { noteSubjectIds } from "@/lib/lessonNoteSubjects";
import type { PickableRecord } from "@/lib/lessonPlanLinks";

// What the linked-record picker offers, one kind at a time (LESSON_PLANS_FEATURE_SPEC.md L7, owner's LP3 choice). Each
// source is used only by the picker's list for its kind, which mounts when that kind is chosen, and reads through the
// same shared listener as the kind's own page (lib/sharedSnapshot.ts): a list opened in the last few minutes costs
// nothing more, and nothing is read until a kind is chosen.

type Source = { records: PickableRecord[]; loading: boolean };

export function useNoteRecords(): Source {
  const { notes, loading } = useLessonNotes();
  return {
    loading,
    records: notes.map((n) => ({
      id: n.id,
      title: n.name,
      subjectIds: noteSubjectIds(n),
      classIds: noteClassIds(n),
    })),
  };
}

export function useRubricRecords(): Source {
  const { rubrics, loading } = useRubricsList({ quiet: true });
  return {
    loading,
    records: rubrics.map((r) => ({ id: r.id, title: r.title })),
  };
}

type Scoped = {
  id: string;
  title?: string;
  subjectId?: string;
  subjectName?: string;
  classId?: string;
};

const scopedRecords = (docs: Scoped[], fallback: string): PickableRecord[] =>
  docs.map((d) => ({
    id: d.id,
    title: d.title || `${d.subjectName ?? ""} ${fallback}`.trim(),
    subjectIds: d.subjectId ? [d.subjectId] : [],
    classIds: d.classId ? [d.classId] : [],
  }));

/** One shared listener's documents, by its key, as the kind's own page reads them. */
function useSharedDocs(key: string | null, build: () => Query) {
  const [docs, setDocs] = useState<Scoped[]>([]);
  const [loading, setLoading] = useState(!!key);
  useEffect(() => {
    if (!key) {
      setLoading(false);
      return;
    }
    setLoading(true);
    return subscribeSnapshot(
      key,
      build(),
      (snap: { docs: { id: string; data: () => unknown }[] }) => {
        setDocs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Scoped, "id">),
          })),
        );
        setLoading(false);
      },
      () => setLoading(false),
    );
    // The query is fixed by its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { docs, loading };
}

/** A teacher's own assignments, or every assignment for an admin (the keys the Assignments page uses). */
export function useAssignmentRecords(): Source {
  const { institutionId, role, user } = useAuth();
  const live = !!institutionId && institutionId !== "*" && !!user;
  const admin = hasAdminView(role);
  const key = !live
    ? null
    : admin
      ? `assignments:${institutionId}:all`
      : `assignments:${institutionId}:own:${user.uid}`;
  const { docs, loading } = useSharedDocs(key, () => {
    const col = institutionCollection(institutionId as string, "assignments");
    return admin ? col : query(col, where("teacherId", "==", user?.uid ?? ""));
  });
  return { loading, records: scopedRecords(docs, "assignment") };
}

/** The school's exams (the key the Exams page uses; staff read them all). */
export function useExamRecords(): Source {
  const { institutionId } = useAuth();
  const key =
    institutionId && institutionId !== "*" ? `exams:${institutionId}` : null;
  const { docs, loading } = useSharedDocs(key, () =>
    institutionCollection(institutionId as string, "exams"),
  );
  return { loading, records: scopedRecords(docs, "exam") };
}
