import { useQuery } from "@tanstack/react-query";
import { getDocs, query, where } from "firebase/firestore";
import { institutionCollection, institutionSubcollection } from "@/lib/paths";
import { emptyColumnsOf } from "@/lib/examGradebookChoice";

// What the exam form's Gradebook section offers (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 3.1, 9): the
// class, subject and term's columns, and their Gradebook results, read once (two queries) each time the form opens. The results query has only equality filters, so it needs no composite index.

export type PickableColumn = {
  id: string;
  label: string;
  maxScore: number;
  columnWeight: number;
};

export function useExamGradebookOptions(p: {
  institutionId: string | null | undefined;
  classId: string;
  subjectId: string;
  termId: string;
  examId?: string;
  enabled: boolean;
}) {
  const { institutionId, classId, subjectId, termId, examId } = p;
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
    ],
    enabled: ready,
    // Read fresh each time the form opens: a column another exam took a moment ago must not be offered again (EG14).
    staleTime: 0,
    queryFn: async () => {
      const gradebookId = `${classId}_${subjectId}_${termId}`;
      const [columnsSnap, resultsSnap] = await Promise.all([
        getDocs(
          institutionSubcollection(
            institutionId!,
            "gradebooks",
            gradebookId,
            "columns",
          ),
        ),
        getDocs(
          query(
            institutionCollection(institutionId!, "results"),
            where("classId", "==", classId),
            where("subjectId", "==", subjectId),
            where("termId", "==", termId),
            where("source", "==", "gradebook"),
          ),
        ),
      ]);
      return {
        columns: columnsSnap.docs.map(
          (d) =>
            ({ id: d.id, ...d.data() }) as PickableColumn & {
              examId?: string;
              examsAverage?: true;
              order?: number;
            },
        ),
        results: resultsSnap.docs.map((d) => ({
          gradebookColumnId: d.data().gradebookColumnId as string | undefined,
        })),
      };
    },
  });
  const data = q.data;
  return {
    ready,
    loading: ready && q.isLoading,
    error: q.isError,
    pickable: data
      ? emptyColumnsOf(data.columns, data.results, examId).sort(
          (a, b) => (a.order ?? 0) - (b.order ?? 0),
        )
      : [],
    hasGradebookResults: (data?.results.length ?? 0) > 0,
    resultCount: data?.results.length ?? 0,
  };
}
