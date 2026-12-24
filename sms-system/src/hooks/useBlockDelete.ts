import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { countBlockUses } from "@/lib/blockDelete";
import { blockDeleteRefusal, blockUseLines } from "@/lib/blockUse";

export type BlockDeletePreflight =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "failed" }
  | { state: "ready"; refusal: string | null };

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
// block, when the dialog opens, never cached. A failed read leaves Delete usable; deleteBlockTerm counts again and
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
    countBlockUses(institutionId, termId, yearId).then(
      (counts) => {
        if (!cancelled)
          setResult({
            state: "ready",
            refusal: blockDeleteRefusal(blockUseLines(counts)),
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

/** What the delete dialog needs for a term: the block's year (if any), the in-use check, and whether Delete waits. */
export function useBlockDelete(
  table: string,
  id: string,
  data: Record<string, unknown> | undefined,
) {
  const { institutionId, institution, role } = useAuth();
  const yearId = blockYearIdFor(table, data, institution?.calendarMode, role);
  const preflight = useBlockDeletePreflight(institutionId, id, yearId);
  const blocked =
    preflight.state === "loading" ||
    (preflight.state === "ready" && !!preflight.refusal);
  return { yearId, preflight, blocked };
}
