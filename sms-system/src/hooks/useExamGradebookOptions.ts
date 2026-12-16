import { useQuery } from "@tanstack/react-query";
import { getCountFromServer, getDocs, query, where } from "firebase/firestore";
import { institutionCollection, institutionSubcollection } from "@/lib/paths";
import {
  EXAMS_COLUMN_ID,
  emptyColumnsOf,
  ownColumnIdFor,
} from "@/lib/examGradebookChoice";
import { useAuth } from "@/lib/AuthContext";

// What the exam form's Gradebook section offers (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 3.1, 9): the
// class, subject and term's columns, the assignments graded into them, and how many scores each column holds, read
// each time the form opens, and how many exams use the Exams column (EG-B1). A count costs one read however many it
// finds, so this is about one read per column plus three, not one read per score. Every query has only equality
// filters, so none needs a composite index.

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
  const [columnsSnap, assignmentsSnap, examsInAverage] = await Promise.all([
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
    getCountFromServer(
      query(
        institutionCollection(institutionId, "exams"),
        ...sameGradebook,
        where("gradebookMode", "==", "exams_average"),
      ),
    ).then((snap) => snap.data().count),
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
  const exams = columns.find((c) => c.id === EXAMS_COLUMN_ID);
  return {
    columns,
    taken: new Set([...scored, ...linked]),
    hasScores: scored.length > 0,
    examsColumn: exams
      ? {
          columnWeight: Number(exams.columnWeight) || 0,
          examCount: examsInAverage,
        }
      : null,
  };
}

/** The taken columns, less the one the exam itself fills. */
const withoutKept = (taken: ReadonlySet<string>, keep?: string) =>
  keep && taken.has(keep)
    ? new Set([...taken].filter((id) => id !== keep))
    : taken;

export function useExamGradebookOptions(p: {
  institutionId: string | null | undefined;
  classId: string;
  subjectId: string;
  termId: string;
  examId?: string;
  /** The column the exam's own scores are in now (EG-C1): offered again, although it holds scores. */
  keepColumnId?: string;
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
      ? emptyColumnsOf(
          data.columns,
          withoutKept(data.taken, p.keepColumnId),
          examId,
        )
          // Its own column is never "an existing column" (PR EG-C2a): picking it would turn it into a picked one.
          .filter((c) => !examId || c.id !== ownColumnIdFor(examId))
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      : [],
    hasGradebookResults: data?.hasScores ?? false,
    /** Every column of the gradebook, for the order of a column the save makes (PR EG-C2a). */
    columns: data?.columns ?? [],
    /** The gradebook's Exams column, or null when the first exam to use it will make it at publish. */
    examsColumn: data?.examsColumn ?? null,
  };
}
