// The shared search box's rules (components/SearchBox.tsx, LESSON_PLANS_FEATURE_SPEC.md clean-up C2). Pure, so the
// key handling and the styles can be tested without a browser.

/** What a key press in the box does: Escape clears a box that has text; otherwise the key behaves as usual. */
export function searchKeyAction(key: string, value: string): "clear" | "none" {
  return key === "Escape" && value !== "" ? "clear" : "none";
}

export type SearchBoxTone = "app" | "public";

// The browser's own clear icon is hidden, so there is never a second ×: the box has its own Clear button, which works
// the same in every browser (Firefox has none of its own).
const INPUT_BASE =
  "w-full min-h-11 rounded-lg border pl-9 pr-11 text-base sm:text-sm outline-none focus:ring-2 " +
  "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none";

const INPUT_TONE: Record<SearchBoxTone, string> = {
  app: "border-gray-300 bg-white text-gray-900 focus:ring-sky-400 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100",
  // The public registration page has its own slate look and no dark mode.
  public:
    "border-slate-200 bg-slate-50 text-slate-900 focus:border-slate-400 focus:ring-slate-900/8",
};

const CLEAR_TONE: Record<SearchBoxTone, string> = {
  app: "text-gray-500 hover:text-gray-700 focus-visible:ring-sky-400 dark:text-gray-400 dark:hover:text-gray-200",
  public: "text-slate-400 hover:text-slate-600 focus-visible:ring-slate-400",
};

export const searchInputClass = (tone: SearchBoxTone): string =>
  `${INPUT_BASE} ${INPUT_TONE[tone]}`;

export const searchClearClass = (tone: SearchBoxTone): string =>
  "absolute right-0 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg " +
  `outline-none focus-visible:ring-2 ${CLEAR_TONE[tone]}`;

export const searchIconClass = (tone: SearchBoxTone): string =>
  `pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${tone === "public" ? "text-slate-400" : "text-gray-400"}`;
