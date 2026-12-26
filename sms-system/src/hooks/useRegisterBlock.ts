import { useState } from "react";
import type { ActiveTimeBlock } from "@/hooks/useInstitutionAcademicCalendar";
import { useCurrentTerm } from "@/lib/CurrentTermContext";
import { startingChoice } from "@/lib/scopeLinking";

// The Time Block dropdown of the General and Subject registers and the Attendance PDF dialog (custom calendar only;
// TERM_SUBJECT_CLASS_LINKING_SPEC.md TL11). It lists the active blocks and shows the one picked here, else
// `preferredTermId` (a link's block, or the dialog's class's block), else the app-wide current term, else the first
// active block. It reads the current term and never writes it, and it remembers no block of its own between visits.
export function useRegisterBlock(
  activeTimeBlocks: readonly ActiveTimeBlock[],
  preferredTermId = "",
) {
  const { currentTermId } = useCurrentTerm();
  const [pickedTermId, setSelectedBlockTermId] = useState("");
  const term = startingChoice(
    activeTimeBlocks.map((b) => b.term),
    pickedTermId || preferredTermId,
    currentTermId,
  );
  const selectedBlock =
    activeTimeBlocks.find((b) => b.term.id === term?.id) ?? null;
  return { selectedBlock, setSelectedBlockTermId };
}
