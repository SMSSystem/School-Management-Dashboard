import { useCallback, useEffect, useRef } from 'react';
import { useNextStep } from 'nextstepjs';
import { tourBridge } from '@/lib/tourBridge';
import {
  GRADEBOOK_ADD_COLUMN_STEP_INDEX,
  GRADEBOOK_COLUMN_MODAL_STEP_INDICES,
  GRADEBOOK_GRID_STEP_INDEX,
} from '@/lib/useTourSteps';

// The Gradebook page's side of its product tour: publishes the modal and the selection to tourBridge, and keeps
// the "Add column" modal and the tour's step in line (below).
export function useGradebookTourBridge({
  showColumnModal,
  setShowColumnModal,
  selectedTermId,
  selectedClassId,
  selectedSubjectId,
}: {
  showColumnModal: boolean;
  setShowColumnModal: (open: boolean) => void;
  selectedTermId: string;
  selectedClassId: string;
  selectedSubjectId: string;
}) {
  const { currentTour, currentStep, isNextStepVisible, setCurrentStep } = useNextStep();
  // Whether the modal was open on the last pass, so its opening and its closing can be told apart.
  const wasOpen = useRef(showColumnModal);
  // Whether the modal's latest closing followed a saved column (the page says so just before closing it).
  const saved = useRef(false);
  const noteColumnSaved = useCallback(() => {
    saved.current = true;
  }, []);

  // ---------------------------------------------------------------------------
  // Tour integration — the "Add column" walkthrough steps only make sense while
  // this modal is open. tourBridge lets the (hook-free) tour validation read live
  // modal state; the last effect closes the modal once the tour steps outside
  // the range that needs it (Next past the last field, or Prev back out).
  // ---------------------------------------------------------------------------

  useEffect(() => {
    tourBridge.gradebookColumnModalOpen = showColumnModal;
  }, [showColumnModal]);

  useEffect(() => {
    tourBridge.gradebookSelectedTermId = selectedTermId;
  }, [selectedTermId]);

  useEffect(() => {
    tourBridge.gradebookSelectedClassId = selectedClassId;
  }, [selectedClassId]);

  useEffect(() => {
    tourBridge.gradebookSelectedSubjectId = selectedSubjectId;
  }, [selectedSubjectId]);

  // The "Add column" modal is a top-layer dialog (components/DialogShell.tsx): the five field steps draw their card
  // inside it (useTourSteps' GRADEBOOK_COLUMN_TOUR_HOST), but the "+ Column" step's card is on the page, behind it.
  // So, only while the gradebook tour runs (a modal opened in normal use is left alone):
  // - opening the modal on the "+ Column" step moves the tour on to the first field;
  // - stepping outside the field steps (Next past the last, Prev back to "+ Column") closes it;
  // - saving a column during a field step moves the tour on to the grid, the step after the fields;
  // - closing it unsaved during a field step (X, Escape, Cancel) takes the tour back to "+ Column", whose card is visible.
  // Ending or skipping the tour leaves the modal as it is.
  useEffect(() => {
    const opened = showColumnModal && !wasOpen.current;
    const closed = !showColumnModal && wasOpen.current;
    wasOpen.current = showColumnModal;
    const columnSaved = closed && saved.current;
    if (opened || closed) saved.current = false;
    const gradebookTourActive =
      isNextStepVisible && currentTour === "gradebook";
    if (!gradebookTourActive) return;
    const onFieldStep = GRADEBOOK_COLUMN_MODAL_STEP_INDICES.includes(currentStep);
    if (opened && currentStep === GRADEBOOK_ADD_COLUMN_STEP_INDEX) {
      setCurrentStep(GRADEBOOK_ADD_COLUMN_STEP_INDEX + 1);
    } else if (showColumnModal && !onFieldStep) {
      setShowColumnModal(false);
    } else if (closed && onFieldStep) {
      setCurrentStep(columnSaved ? GRADEBOOK_GRID_STEP_INDEX : GRADEBOOK_ADD_COLUMN_STEP_INDEX);
    }
  // setShowColumnModal is the page's useState setter, so it never changes; listed to satisfy the lint rule.
  }, [currentTour, currentStep, isNextStepVisible, showColumnModal, setShowColumnModal, setCurrentStep]);

  return { noteColumnSaved };
}
