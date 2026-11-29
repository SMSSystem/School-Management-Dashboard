import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  DocumentValidationError,
  needsBlobStore,
  processDocumentUpload,
  uploadSizeProblem,
} from "@/lib/documentUpload";
import { largeUploadPolicy, readBudgetWarning } from "@/lib/blobStore";
import {
  addedFilesMessage,
  newRecordFileId,
  type SkippedFile,
} from "@/lib/recordFiles/recordFileLimits";
import {
  NO_FILE_EDIT,
  fileEditChanged,
  fileEditFrom,
  planFilesAfter,
  validatePlanFile,
  type AddedPlanFile,
  type PlanFileEdit,
} from "@/lib/lessonPlanFiles";
import type { LessonPlanFile } from "@/types/lessonPlans";

// The editor's files (LESSON_PLANS_FEATURE_SPEC.md section 7.4): those the plan has, which stay, and those picked now,
// each checked as a lesson note's are (size first, so a file over a limit is never read). Picked files live only on this
// page until Save: they are not in the tab draft, so a reload drops them, and the page counts them as unsaved changes.

export function usePlanFiles(
  saved: readonly LessonPlanFile[] | undefined,
  ready: boolean,
) {
  const { role, institutionId } = useAuth();
  const policy = largeUploadPolicy(role);
  const [edit, setEdit] = useState<PlanFileEdit>(NO_FILE_EDIT);
  const [started, setStarted] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [budgetWarning, setBudgetWarning] = useState<string | null>(null);

  // Starts from the saved plan's files once it has loaded (a new plan or a copy has none).
  useEffect(() => {
    if (!ready || started) return;
    setStarted(true);
    setEdit(fileEditFrom(saved));
  }, [ready, started, saved]);

  const add = async (chosen: File[]) => {
    if (chosen.length === 0) return;
    setMessage(null);
    setProcessing(true);
    const accepted: AddedPlanFile[] = [];
    const skipped: SkippedFile[] = [];
    for (const file of chosen) {
      const problem =
        uploadSizeProblem(file.size, policy) ??
        validatePlanFile([...planFilesAfter(edit), ...accepted], file);
      if (problem) {
        skipped.push({ fileName: file.name, reason: problem });
        continue;
      }
      try {
        const processed = await processDocumentUpload(file, { large: policy });
        accepted.push({ ...processed, id: newRecordFileId() });
      } catch (err) {
        skipped.push({
          fileName: file.name,
          reason:
            err instanceof DocumentValidationError
              ? err.message
              : "Could not process this file.",
        });
      }
    }
    if (accepted.length > 0)
      setEdit((e) => ({ ...e, added: [...e.added, ...accepted] }));
    setMessage(addedFilesMessage(accepted.length, skipped));
    setProcessing(false);
    if (institutionId && accepted.some((f) => needsBlobStore(f.size)))
      void readBudgetWarning(institutionId).then(setBudgetWarning);
  };

  const remove = (id: string) =>
    setEdit((e) => ({
      ...e,
      keptIds: e.keptIds.filter((k) => k !== id),
      added: e.added.filter((f) => f.id !== id),
    }));

  return {
    edit,
    files: planFilesAfter(edit),
    changed: fileEditChanged(edit),
    policy,
    processing,
    message,
    budgetWarning: edit.added.some((f) => needsBlobStore(f.size))
      ? budgetWarning
      : null,
    add,
    remove,
  };
}
