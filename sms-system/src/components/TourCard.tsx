import { useEffect, useState } from "react";
import type { CardComponentProps } from "nextstepjs";
import { useNextStep } from "nextstepjs";
import { tourValidation } from "@/lib/tourValidation";

const TourCard = ({
  step,
  currentStep,
  totalSteps,
  nextStep,
  prevStep,
  skipTour,
  arrow,
}: CardComponentProps) => {
  const { currentTour } = useNextStep();
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);

  // Clear any stale blocked-message when the step or tour changes.
  useEffect(() => {
    setBlockedMessage(null);
  }, [currentStep, currentTour]);

  const isLast = currentStep + 1 === totalSteps;
  const progressPct = ((currentStep + 1) / totalSteps) * 100;

  const handleNext = async () => {
    const gate = currentTour
      ? tourValidation[currentTour]?.[currentStep]
      : undefined;
    if (gate && !(await gate.validation())) {
      setBlockedMessage(gate.validationMessage);
      return;
    }
    setBlockedMessage(null);
    nextStep();
  };

  return (
    // 28rem wide, but never wider than the screen less a margin: page tours reach phones (the Schedule tour is the
    // first one students and parents get), where a fixed 448 px card ran off a 375 px screen.
    <div className="w-[min(28rem,calc(100vw-2rem))] bg-white dark:bg-gray-800 rounded-xl shadow-xl">
      <div className="p-5 flex flex-col gap-3">
        <div className="h-1 bg-gray-100 dark:bg-gray-700 rounded-xl overflow-hidden">
          <div
            className="h-full transition-all duration-500"
            style={{
              width: `${progressPct}%`,
              backgroundColor: "var(--brand-button-bg, #0284c7)",
            }}
          />
        </div>

        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-50 leading-snug">
          {step.title}
        </h3>
        <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
          {step.content}
        </p>

        {blockedMessage && (
          <p className="text-xs text-red-500 dark:text-red-400" role="alert">
            {blockedMessage}
          </p>
        )}

        <div className="flex items-center justify-between pt-1">
          {skipTour ? (
            <button
              onClick={skipTour}
              className="text-xs text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-gray-100 transition-colors"
            >
              Skip Tour
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            {currentStep > 0 && (
              <button
                onClick={prevStep}
                className="px-3 py-1.5 text-sm border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                ← Prev
              </button>
            )}
            <button
              onClick={handleNext}
              className="px-4 py-1.5 text-sm text-white rounded-lg font-medium hover:opacity-90 transition-opacity duration-150"
              style={{ backgroundColor: "var(--brand-button-bg, #0284c7)" }}
            >
              {isLast ? "Finish Tour" : "Next →"}
            </button>
          </div>
        </div>
      </div>

      {arrow}
    </div>
  );
};

export default TourCard;
