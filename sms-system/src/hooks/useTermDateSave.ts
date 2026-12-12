import { useState } from "react";
import { termEditNotice, validateTermDates } from "@/lib/assignmentDates";
import { applyTermEdit, planTermEdit } from "@/lib/termEditSave";
import { reportError } from "@/lib/reportError";
import type { TermEditPlan } from "@/lib/assignmentDates";

type Dates = { startDate: string; endDate: string };

/**
 * Saving a term's dates with the check of S13 and the assignment updates of S24 and S25 (SUBMISSION_FILES_SPEC.md),
 * for the Academic Calendar's term edit and the Terms list's form. When the new dates move or strand any assignment,
 * the first Save only lists them (`notice`); a second Save with the same dates confirms and saves.
 */
export function useTermDateSave(institutionId: string | null | undefined) {
  const [notice, setNotice] = useState<string[] | null>(null);
  const [pending, setPending] = useState<{ key: string; plan: TermEditPlan } | null>(null);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setNotice(null);
    setPending(null);
    setError(null);
  }

  /** Saves, or lists what needs confirming first. Resolves true once the term is saved. */
  async function save(p: { termId?: string; original?: Partial<Dates>; next: Dates; saveTerm: () => Promise<void> }) {
    setError(null);
    const problem = validateTermDates(p.next.startDate, p.next.endDate);
    if (problem) {
      setError(problem);
      return false;
    }
    const datesChanged =
      p.next.startDate !== p.original?.startDate || p.next.endDate !== p.original?.endDate;
    try {
      if (!p.termId || !datesChanged || !institutionId || institutionId === "*") {
        await p.saveTerm();
      } else {
        const key = `${p.termId}|${p.next.startDate}|${p.next.endDate}`;
        const plan =
          pending?.key === key
            ? pending.plan
            : await planTermEdit(institutionId, p.termId, p.next, p.original?.endDate);
        const lines = termEditNotice(plan, p.next.endDate);
        if (lines.length > 0 && pending?.key !== key) {
          setPending({ key, plan });
          setNotice(lines);
          return false;
        }
        await applyTermEdit(institutionId, plan, p.saveTerm);
      }
      reset();
      return true;
    } catch (err) {
      reportError(err, { what: "term dates", quiet: true });
      setError("Could not save the term. Check your connection and try again.");
      return false;
    }
  }

  return { save, notice, error, reset, confirming: notice !== null };
}
