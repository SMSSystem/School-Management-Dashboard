import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { classTermKey } from "@/hooks/useClassTerms";
import { queryClient } from "@/lib/queryClient";
import { USE_MOCK } from "@/lib/data";
import { resetRunPastAssignments } from "@/lib/classTermAssignments";
import {
  classTermSessionDocs,
  deleteSessionDocs,
} from "@/lib/sessionChangesData";
import { invalidateSessionChanges } from "@/lib/sessionChangesQuery";
import { REFERENCE_STALE_MS } from "@/lib/queryPolicies";
import { classTermWarning } from "./classTermChangeText";

// SC29 (SESSION_CHANGES_SPEC.md, section 7): a class moved to another term loses its session changes in the old term.
// The Class form warns once the Term choice differs from the saved one (one count query, cached), and after the class
// is saved deletes them and their subject-end docs, read afresh then. The rules allow those deletes only once the
// class names the new term, so they always follow the class's save. If one fails, the leftovers are ignored by every
// page (their term isn't the class's) and saving again finishes the job. Then the class's old-term assignments that
// ended at a subject end past the block's end go back on the old term's end (SC-D1, lib/classTermAssignments.ts).

const idOf = (value: unknown) =>
  typeof value === "string" ? value : undefined;

export function useClassTermChange(
  institutionId: string | null | undefined,
  type: "create" | "update",
  data: Record<string, unknown> | undefined,
  chosen: unknown,
) {
  const [failed, setFailed] = useState(false);
  const classId = type === "update" ? idOf(data?.id) : undefined;
  const savedTermId = idOf(data?.termId);
  const chosenTermId = idOf(chosen);
  const moving =
    !USE_MOCK &&
    !!institutionId &&
    !!classId &&
    !!savedTermId &&
    !!chosenTermId &&
    chosenTermId !== savedTermId;
  const count = useQuery({
    queryKey: [
      "sessionChanges",
      institutionId ?? "",
      "classTerm",
      classId ?? "",
      savedTermId ?? "",
    ],
    queryFn: () =>
      classTermSessionDocs(
        institutionId as string,
        classId as string,
        savedTermId as string,
      ),
    enabled: moving,
    staleTime: REFERENCE_STALE_MS,
  });
  const changeCount = moving ? (count.data?.changeCount ?? 0) : 0;

  /** After the class's save: deletes the old term's session docs when the term changed. True when nothing is left. */
  async function cleanUp(newTerm: unknown): Promise<boolean> {
    const newTermId = idOf(newTerm);
    if (
      USE_MOCK ||
      !institutionId ||
      !classId ||
      !savedTermId ||
      !newTermId ||
      newTermId === savedTermId
    )
      return true;
    // The class's new term, for the pages' current-term filter on this device (useClassTerms).
    void queryClient.invalidateQueries({
      queryKey: classTermKey(institutionId, classId),
    });
    try {
      const { refs } = await classTermSessionDocs(
        institutionId,
        classId,
        savedTermId,
      );
      await deleteSessionDocs(refs);
      if (refs.length > 0) await invalidateSessionChanges(institutionId);
      await resetRunPastAssignments(institutionId, classId, savedTermId);
      setFailed(false);
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }

  return {
    warning: changeCount > 0 ? classTermWarning(changeCount) : null,
    failed,
    cleanUp,
  };
}
