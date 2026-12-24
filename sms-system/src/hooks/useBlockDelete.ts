import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { countBlockUses, countYearTerms } from "@/lib/blockDelete";
import { blockDeleteRefusal, blockUseLines } from "@/lib/blockUse";

export type BlockDeletePreflight =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "failed" }
  /** `shared`: the year holds other terms, so the term goes alone (no block delete, no in-use check). */
  | { state: "ready"; refusal: string | null; shared: boolean };

/**
 * The year of the custom time block a term delete takes with it (SESSION_CHANGES_SPEC.md SC21), or undefined. Only an
 * institution admin of a custom-calendar school deletes a block: they alone write years and days off (SC25); anyone
 * else, a standard term and a term with no year keep the plain term delete.
 */
export function blockYearIdFor(
  table: string,
  data: Record<string, unknown> | undefined,
  calendarMode: string | undefined,
  role: string | null | undefined,
): string | undefined {
  if (table !== "term" || calendarMode !== "custom") return undefined;
  if (role !== "institution_admin") return undefined;
  const yearId = data?.academicYearId;
  return typeof yearId === "string" && yearId ? yearId : undefined;
}

// Whether a custom time block's term may be deleted (SC27): one count read per kind of record that can point to the
// block, and one of the year's terms, when the dialog opens, never cached. A failed read leaves Delete usable; deleteBlockTerm counts again and
// refuses a block in use.
function useBlockDeletePreflight(
  institutionId: string | null,
  termId: string,
  yearId: string | undefined,
): BlockDeletePreflight {
  const [result, setResult] = useState<BlockDeletePreflight>({ state: "idle" });
  useEffect(() => {
    if (!institutionId || !yearId) return;
    let cancelled = false;
    setResult({ state: "loading" });
    Promise.all([
      countBlockUses(institutionId, termId, yearId),
      countYearTerms(institutionId, yearId),
    ]).then(
      ([counts, terms]) => {
        if (!cancelled)
          setResult({
            state: "ready",
            refusal: blockDeleteRefusal(blockUseLines(counts)),
            shared: terms > 1,
          });
      },
      () => {
        if (!cancelled) setResult({ state: "failed" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [institutionId, termId, yearId]);
  return result;
}

/**
 * The year the delete takes (none once the year proves shared) and whether Delete waits. Delete waits from the first
 * render, before the check starts, and while a block is in use; a failed check leaves it usable (the delete checks
 * again).
 */
export function blockDeleteState(
  yearId: string | undefined,
  preflight: BlockDeletePreflight,
): { yearId: string | undefined; blocked: boolean } {
  if (!yearId) return { yearId: undefined, blocked: false };
  if (preflight.state === "idle" || preflight.state === "loading")
    return { yearId, blocked: true };
  if (preflight.state === "failed") return { yearId, blocked: false };
  if (preflight.shared) return { yearId: undefined, blocked: false };
  return { yearId, blocked: !!preflight.refusal };
}

/** What the delete dialog needs for a term: the block's year (if any), the in-use check, and whether Delete waits. */
export function useBlockDelete(
  table: string,
  id: string,
  data: Record<string, unknown> | undefined,
) {
  const { institutionId, institution, role } = useAuth();
  const blockYearId = blockYearIdFor(
    table,
    data,
    institution?.calendarMode,
    role,
  );
  const preflight = useBlockDeletePreflight(institutionId, id, blockYearId);
  return { ...blockDeleteState(blockYearId, preflight), preflight };
}
