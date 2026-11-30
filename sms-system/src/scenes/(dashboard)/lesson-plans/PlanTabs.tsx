import type { KeyboardEvent } from "react";
import {
  PANEL_ID,
  TAB_LABEL,
  nextTabIndex,
  tabId,
  type PlanTab,
} from "./lessonPlansView";

// The Lesson Plans list's tabs, as the WAI-ARIA tabs pattern: only the chosen tab is in the Tab order, and the arrow
// keys, Home and End move between the tabs, choosing as they go. The To review tab says how many plans wait.
export default function PlanTabs({
  tabs,
  tab,
  reviewCount,
  onChange,
}: {
  tabs: PlanTab[];
  tab: PlanTab;
  reviewCount: number;
  onChange: (t: PlanTab) => void;
}) {
  if (tabs.length < 2) return null;
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const next = nextTabIndex(e.key, tabs.indexOf(tab), tabs.length);
    if (next === null) return;
    e.preventDefault();
    onChange(tabs[next]);
    document.getElementById(tabId(tabs[next]))?.focus();
  };
  return (
    <div
      id="tour-lesson-plans-tabs"
      role="tablist"
      aria-label="Which plans"
      className="mt-4 flex gap-2 overflow-x-auto border-b border-gray-200 dark:border-gray-700"
    >
      {tabs.map((t) => (
        <button
          key={t}
          id={tabId(t)}
          type="button"
          role="tab"
          aria-selected={t === tab}
          aria-controls={PANEL_ID}
          tabIndex={t === tab ? 0 : -1}
          onClick={() => onChange(t)}
          onKeyDown={onKeyDown}
          className={`min-h-11 shrink-0 px-3 text-sm font-medium border-b-2 -mb-px ${
            t === tab
              ? "border-sky-600 text-sky-700 dark:border-sky-400 dark:text-sky-300"
              : "border-transparent text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
          }`}
        >
          {TAB_LABEL[t]}
          {t === "review" && reviewCount > 0 ? ` (${reviewCount})` : ""}
        </button>
      ))}
    </div>
  );
}
