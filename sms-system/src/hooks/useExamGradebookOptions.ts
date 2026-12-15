import { useQuery } from "@tanstack/react-query";
import { getCountFromServer, getDocs, query, where } from "firebase/firestore";
import { institutionCollection, institutionSubcollection } from "@/lib/paths";
import { emptyColumnsOf } from "@/lib/examGradebookChoice";
import { useAuth } from "@/lib/AuthContext";

// What the exam form's Gradebook section offers (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 3.1, 9): the
// class, subject and term's columns, the assignments graded into them, and how many scores each column holds, read
// each time the form opens. A count costs one read however many scores it finds, so this is about one read per column
// plus two queries, not one read per score. Every query has only equality filters, so none needs a composite index.

export type PickableColumn = {
  id: string;
  label: string;
  maxScore: number;
  columnWeight: number;
};

type ColumnDoc = PickableColumn & {
  examId?: string;
  examsAverage?: true;
  examDeleted?: true;
  order?: number;
};

async function loadOptions(
  institutionId: string,
  classId: string,
  subjectId: string,
  termId: string,
  ownerUid: string | null,
) {
  const gradebookId = `${classId}_${subjectId}_${termId}`;
  const sameGradebook = [
    where("classId", "==", classId),
    where("subjectId", "==", subjectId),
    where("termId", "==", termId),
  ];
  const [columnsSnap, assignmentsSnap] = await Promise.all([
    getDocs(
      institutionSubcollection(
        institutionId,
        "gradebooks",
        gradebookId,
        "columns",
      ),
    ),
    // An assignment graded in the Gradebook keeps its column in gradebookColumnId; the column itself isn't marked.
    // A teacher may list only their own assignments (firestore.rules), so their query says so; another teacher's
    // assignment is seen once it holds scores, through the counts below.
    getDocs(
      query(
        institutionCollection(institutionId, "assignments"),
        ...sameGradebook,
        where("gradingMode", "==", "gradebook"),
        ...(ownerUid ? [where("teacherId", "==", ownerUid)] : []),
      ),
    ),
  ]);
  const columns = columnsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as ColumnDoc,
  );
  const counts = await Promise.all(
    columns.map((c) =>
      getCountFromServer(
        query(
          institutionCollection(institutionId, "results"),
          ...sameGradebook,
          where("gradebookColumnId", "==", c.id),
        ),
      ).then((snap) => snap.data().count),
    ),
  );
  const scored = columns.filter((_, i) => counts[i] > 0).map((c) => c.id);
  const linked = assignmentsSnap.docs
    .map((d) => d.data().gradebookColumnId as string | undefined)
    .filter((id): id is string => !!id);
  return {
    columns,
    taken: new Set([...scored, ...linked]),
    hasScores: scored.length > 0,
  };
}

export function useExamGradebookOptions(p: {
  institutionId: string | null | undefined;
  classId: string;
  subjectId: string;
  termId: string;
  examId?: string;
  enabled: boolean;
}) {
  const { institutionId, classId, subjectId, termId, examId } = p;
  const { user, role } = useAuth();
  const ownerUid =
    role === "senior_teacher" || role === "regular_teacher"
      ? (user?.uid ?? null)
      : null;
  const ready =
    p.enabled &&
    !!institutionId &&
    institutionId !== "*" &&
    !!classId &&
    !!subjectId &&
    !!termId;
  const q = useQuery({
    queryKey: [
      "examGradebookOptions",
      institutionId,
      classId,
      subjectId,
      termId,
      ownerUid,
    ],
    enabled: ready,
    // Read fresh each time the form opens: a column another exam took a moment ago must not be offered again (EG14).
    staleTime: 0,
    queryFn: () =>
      loadOptions(institutionId!, classId, subjectId, termId, ownerUid),
  });
  const data = q.data;
  return {
    ready,
    loading: ready && q.isLoading,
    error: q.isError,
    pickable: data
      ? emptyColumnsOf(data.columns, data.taken, examId).sort(
          (a, b) => (a.order ?? 0) - (b.order ?? 0),
        )
      : [],
    hasGradebookResults: data?.hasScores ?? false,
  };
}
