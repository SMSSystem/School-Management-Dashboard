import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useCurrentTerm } from "@/lib/CurrentTermContext";
import { fitChoice, termsForClass, type ClassRef, type TermRef } from "@/lib/scopeLinking";

type GenMode = "single" | "batch";
export type BatchProgress = { done: number; total: number; errors: string[] };

// The state of the admin's "generate" panel on the Report Cards and Progress Reports pages:
// whether it is open, which mode, what is picked, and what the last run said. The two pages run
// different generators (their handlers stay in the pages) and only share this shape.
export function useGeneratePanelState() {
  // Seeded once from the app-wide "current term" (DEV_NOTES Item 6.2) as a convenient starting
  // point for the panel — this is a one-off generation parameter ("produce a report for term X"),
  // not an ongoing work context, so it deliberately doesn't write back. Seeded via an effect (not
  // a useState initializer) because currentTermId can still be '' at mount (its own onSnapshot
  // listener hasn't resolved yet). It runs once, and never overwrites a value the user already
  // picked while waiting for it to resolve, so a term the batch's class cleared stays cleared
  // (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL25).
  const { currentTermId } = useCurrentTerm();

  const [showPanel, setShowPanel] = useState(false);
  const [genMode, setGenMode] = useState<GenMode>("single");
  const [genStudentId, setGenStudentId] = useState("");
  const [genTermId, setGenTermId] = useState("");
  const [batchClassId, setBatchClassId] = useState("");
  const [batchTermId, setBatchTermId] = useState("");
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !currentTermId) return;
    seeded.current = true;
    setGenTermId((picked) => picked || currentTermId);
    setBatchTermId((picked) => picked || currentTermId);
  }, [currentTermId]);

  const [generating, setGenerating] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelWarnings, setPanelWarnings] = useState<string[]>([]);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);

  const clearMessages = () => {
    setPanelError(null);
    setPanelWarnings([]);
    setBatchProgress(null);
  };
  const closePanel = () => {
    setShowPanel(false);
    clearMessages();
  };
  const togglePanel = () => {
    setShowPanel((p) => !p);
    clearMessages();
  };

  return {
    showPanel,
    setShowPanel,
    genMode,
    setGenMode,
    genStudentId,
    setGenStudentId,
    genTermId,
    setGenTermId,
    batchClassId,
    setBatchClassId,
    batchTermId,
    setBatchTermId,
    generating,
    setGenerating,
    panelError,
    setPanelError,
    panelWarnings,
    setPanelWarnings,
    batchProgress,
    setBatchProgress,
    closePanel,
    togglePanel,
  };
}

export type GeneratePanelState = ReturnType<typeof useGeneratePanelState>;

/**
 * The batch's Term list: the Class leads, as on Results (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL25). It lists the terms
 * the class is part of (its time block, or its school year's terms); another class clears a term that does not fit, or
 * picks the class's only term. No class chosen lists every term. Worked out over the cached lists: no reads.
 */
export function useBatchTerms<T extends TermRef>(
  panel: Pick<GeneratePanelState, "batchClassId" | "batchTermId" | "setBatchTermId">,
  terms: readonly T[],
  classes: readonly ClassRef[],
): T[] {
  const { institution } = useAuth();
  const isCustomMode = institution?.calendarMode === "custom";
  const { batchClassId, batchTermId, setBatchTermId } = panel;
  const classTermId = classes.find((c) => c.id === batchClassId)?.termId;
  const options = useMemo(
    () => termsForClass(terms, classTermId, isCustomMode),
    [terms, classTermId, isCustomMode],
  );
  const fitted = batchClassId && terms.length > 0 ? fitChoice(batchTermId, options) : batchTermId;
  useEffect(() => {
    if (fitted !== batchTermId) setBatchTermId(fitted);
  }, [fitted, batchTermId, setBatchTermId]);
  return options;
}
