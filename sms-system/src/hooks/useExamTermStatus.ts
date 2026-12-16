import { useQuery } from "@tanstack/react-query";
import { getDoc } from "firebase/firestore";
import { institutionDoc } from "@/lib/paths";

// The status of an exam's term (one read, cached), for the results screen's changes that stop once the term is
// completed: Excused marks (EXAMS_IN_GRADEBOOK_SPEC.md EG16, PR EG-B2) and the Gradebook choice (EG5, PR EG-C1). Both
// share this query, so the screen reads the term once.
export function useExamTermStatus(
  institutionId: string | null | undefined,
  termId: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["examTermStatus", institutionId, termId],
    enabled: enabled && !!institutionId && institutionId !== "*" && !!termId,
    queryFn: async () => {
      const snap = await getDoc(
        institutionDoc(institutionId!, "terms", termId!),
      );
      return snap.exists()
        ? (snap.data().status as string | undefined)
        : undefined;
    },
  });
}
