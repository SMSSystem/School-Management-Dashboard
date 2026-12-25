import { useState } from "react";
import {
  termEditNotice,
  termEditPlan,
  validateTermDates,
  type TermEditPlan,
} from "@/lib/assignmentDates";
import { planTermEdit } from "@/lib/termEditSave";
import {
  blockDatesRefusals,
  type DateRange,
  type RegisterOutside,
} from "@/lib/blockDates";
import {
  findRegistersOutside,
  saveBlockDates,
  type BlockDatesSave,
} from "@/lib/blockDatesSave";
import { sessionDocsWhere, type SessionDocs } from "@/lib/sessionChangesData";
import { reportError } from "@/lib/reportError";
import type { SubjectDocument } from "@/types/institution";

type SaveInput = Omit<
  BlockDatesSave,
  "institutionId" | "assignmentPlan" | "registersOutside" | "sessions"
> & {
  classes: { id: string; name: string; termId?: string }[];
  subjects: (Pick<SubjectDocument, "name" | "classScope" | "classIds"> & {
    id: string;
  })[];
};

const NO_SESSIONS: SessionDocs = { changes: [], ends: [], refs: [] };

/**
 * Saving a custom time block's dates (SESSION_CHANGES_SPEC.md 6.1), for Edit dates, "Make them match" and TermForm in
 * custom mode. A Save first checks the registers and session changes outside the new dates (refused while any exist)
 * and what the dates do to the term's assignments; when assignments move, it lists them (`notice`) and a second Save
 * with the same dates confirms, as useTermDateSave does for a standard term.
 */
export function useBlockDatesSave(institutionId: string | null | undefined) {
  const [notice, setNotice] = useState<string[] | null>(null);
  const [refusals, setRefusals] = useState<string[]>([]);
  const [pending, setPending] = useState<{
    key: string;
    plan: TermEditPlan;
    registersOutside: RegisterOutside[];
    sessions: SessionDocs;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setNotice(null);
    setRefusals([]);
    setPending(null);
    setError(null);
  }

  async function check(p: SaveInput, key: string) {
    if (pending?.key === key) return pending;
    const id = institutionId as string;
    const datesChanged = !sameRange(p.block.term, p.next);
    const registersOutside = datesChanged
      ? await findRegistersOutside(id, p.block, p.next, p.classes, p.subjects)
      : [];
    const sessions = datesChanged
      ? await sessionDocsWhere(id, "termId", p.block.term.id)
      : NO_SESSIONS;
    const plan = datesChanged
      ? // Run-past assignments keep their class's subject end while it still runs past the new end (SC7).
        await planTermEdit(
          id,
          p.block.term.id,
          p.next,
          p.block.term.endDate,
          sessions.ends,
        )
      : termEditPlan(
          [],
          p.next.startDate,
          p.next.endDate,
          p.block.term.endDate,
        );
    return { key, plan, registersOutside, sessions };
  }

  /** Saves, or shows what stops or needs confirming first. Resolves true once the block is saved. */
  async function save(p: SaveInput): Promise<boolean> {
    setError(null);
    const problem = validateTermDates(p.next.startDate, p.next.endDate);
    if (problem) {
      setError(problem);
      return false;
    }
    if (!institutionId || institutionId === "*") return false;
    try {
      const key = `${p.block.term.id}|${p.next.startDate}|${p.next.endDate}`;
      const checked = await check(p, key);
      const stop = blockDatesRefusals({
        registersOutside: checked.registersOutside,
        sessionChanges: checked.sessions.changes,
        next: p.next,
      });
      setRefusals(stop);
      if (stop.length > 0) {
        setPending(null);
        setNotice(null);
        return false;
      }
      const lines = termEditNotice(checked.plan, p.next.endDate);
      if (lines.length > 0 && pending?.key !== key) {
        setPending(checked);
        setNotice(lines);
        return false;
      }
      await saveBlockDates({
        ...p,
        institutionId,
        assignmentPlan: checked.plan,
        registersOutside: checked.registersOutside,
        sessions: checked.sessions,
      });
      reset();
      return true;
    } catch (err) {
      reportError(err, { what: "time block dates", quiet: true });
      setError(
        "Could not save the dates. Check your connection and try again.",
      );
      return false;
    }
  }

  return { save, notice, refusals, error, reset, confirming: notice !== null };
}

function sameRange(a: DateRange, b: DateRange): boolean {
  return a.startDate === b.startDate && a.endDate === b.endDate;
}
