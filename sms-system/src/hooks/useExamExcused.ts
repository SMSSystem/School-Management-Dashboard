import { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { actorName, staffFallback } from "@/lib/auditLog";
import type { ExcusedProps } from "@/components/exam/results/ResultsTable";
import { resultCsvColumns, type ResultRow } from "@/lib/examResultsRows";
import { csvColumnsWithExcused } from "@/lib/examExcusedFields";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getDoc } from "firebase/firestore";
import { institutionDoc } from "@/lib/paths";
import { loadExcused, setExcused, type ExcusedExam } from "@/lib/examExcused";
import { classifyError, describeError, reportError } from "@/lib/reportError";

// Excused marks on an exam's results screen (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG16, PR EG-B2). Only
// for an exam in the Exams column: its marks (one query) and whether its term is completed (one read), after which the
// marks can no longer change. Nothing is read for any other exam. Marking is offered once the exam has closed, to
// those who run it (`canManage`), until the term is completed; `onChange` opens the page's dialog.
export function useExamExcused(
  exam: (ExcusedExam & { gradebookMode?: string }) | null,
  canManage: boolean,
  phase: string,
  onChange: (row: ResultRow, excused: boolean) => void,
) {
  const { user, role, displayName, institutionId } = useAuth();
  const actor = user
    ? {
        uid: user.uid,
        name: actorName(displayName, user.email, staffFallback(role)),
      }
    : null;
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const active =
    !!exam &&
    exam.gradebookMode === "exams_average" &&
    !!institutionId &&
    institutionId !== "*";
  const key = ["examExcused", institutionId, exam?.id];
  const marks = useQuery({
    queryKey: key,
    enabled: active,
    queryFn: () => loadExcused(institutionId!, exam!.id),
  });
  const term = useQuery({
    queryKey: ["examExcusedTerm", institutionId, exam?.termId],
    enabled: active && !!exam?.termId,
    queryFn: async () => {
      const snap = await getDoc(
        institutionDoc(institutionId!, "terms", exam!.termId),
      );
      return snap.exists()
        ? (snap.data().status as string | undefined)
        : undefined;
    },
  });

  /** Marks or unmarks one student; returns null when it worked, otherwise the message. */
  const change = async (
    student: { studentId: string; studentName: string },
    excused: boolean,
    reason?: string,
  ): Promise<string | null> => {
    if (!active || !actor || busy) return "Please wait a moment and try again.";
    setBusy(true);
    try {
      await setExcused({
        institutionId: institutionId!,
        exam: exam!,
        student,
        excused,
        reason,
        actor,
      });
      await queryClient.invalidateQueries({ queryKey: key });
      return null;
    } catch (err) {
      reportError(err, { what: "the Excused mark", quiet: true });
      return describeError(classifyError(err), "the Excused mark");
    } finally {
      setBusy(false);
    }
  };

  const open = term.data !== "completed";
  const tableProps: ExcusedProps | undefined = active
    ? {
        ids: marks.data ?? new Set<string>(),
        canMark:
          canManage && open && (phase === "closed" || phase === "finalized"),
        canRemove: canManage && open,
        onChange,
      }
    : undefined;

  // The results CSV says Excused for an excused student, as the table does.
  const exportColumns = tableProps
    ? csvColumnsWithExcused(resultCsvColumns, tableProps.ids)
    : resultCsvColumns;

  return { tableProps, exportColumns, busy, change };
}
