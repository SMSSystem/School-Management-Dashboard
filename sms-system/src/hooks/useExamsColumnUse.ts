import { useQuery } from "@tanstack/react-query";
import { getCountFromServer, query, where } from "firebase/firestore";
import { institutionCollection } from "@/lib/paths";

// How many exams use a gradebook's Exams column (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG15, PR EG-C1):
// once none does, the Gradebook offers Delete on it again. One count read, only when the gradebook has an Exams
// column, read afresh on each open (so Delete never follows an exam that just joined it); equality filters only, so no
// index.
export function useExamsColumnUse(
  institutionId: string | null | undefined,
  scope: { classId: string; subjectId: string; termId: string },
  hasExamsColumn: boolean,
): number | undefined {
  const { classId, subjectId, termId } = scope;
  const q = useQuery({
    queryKey: ["examsColumnUse", institutionId, classId, subjectId, termId],
    staleTime: 0,
    enabled:
      hasExamsColumn &&
      !!institutionId &&
      institutionId !== "*" &&
      !!classId &&
      !!subjectId &&
      !!termId,
    queryFn: async () =>
      (
        await getCountFromServer(
          query(
            institutionCollection(institutionId!, "exams"),
            where("classId", "==", classId),
            where("subjectId", "==", subjectId),
            where("termId", "==", termId),
            where("gradebookMode", "==", "exams_average"),
          ),
        )
      ).data().count,
  });
  return q.data;
}
