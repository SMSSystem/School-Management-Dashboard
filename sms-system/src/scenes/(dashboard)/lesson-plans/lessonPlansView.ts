import type { LessonPlanStatus } from "@/types/lessonPlans";
import type { LessonPlan } from "@/hooks/useLessonPlans";

// The Lesson Plans list's rules that need no screen (LESSON_PLANS_FEATURE_SPEC.md section 11.2): which tabs a role has,
// which plans each tab shows, the filters, and the options they offer. Pure.

export type PlanTab = "mine" | "review" | "department" | "all";

export const TAB_LABEL: Record<PlanTab, string> = {
  mine: "My plans",
  review: "To review",
  department: "My department",
  all: "All plans",
};

/** The id of a tab, and of the panel the tabs control, which tie them together for assistive technology. */
export const tabId = (t: PlanTab) => `lesson-plans-tab-${t}`;
export const PANEL_ID = "lesson-plans-panel";

/** The tabs a role sees, in order; the first is where the page opens. */
export function tabsFor(role: string | null): PlanTab[] {
  switch (role) {
    case "institution_admin":
      return ["mine", "review", "all"];
    case "spectator":
      return ["all"];
    case "senior_teacher":
      return ["mine", "review", "department"];
    case "regular_teacher":
      return ["mine"];
    default:
      return [];
  }
}

/**
 * The tab a key moves to in the tab list (the WAI-ARIA tabs pattern): left and right wrap around, Home and End go to
 * the ends. Null for any other key.
 */
export function nextTabIndex(
  key: string,
  index: number,
  count: number,
): number | null {
  if (count < 1) return null;
  if (key === "ArrowRight") return (index + 1) % count;
  if (key === "ArrowLeft") return (index - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

/** Which plans a tab reads: the To review tab its own query (only while open), every other tab the main list. */
export const scopeFor = (tab: PlanTab): "main" | "review" =>
  tab === "review" ? "review" : "main";

/** A tab from the URL, if this role has it; otherwise the role's first tab. */
export function chosenTab(
  raw: string | null,
  role: string | null,
): PlanTab | null {
  const tabs = tabsFor(role);
  return (tabs as string[]).includes(raw ?? "")
    ? (raw as PlanTab)
    : (tabs[0] ?? null);
}

export type PlanFilters = {
  search: string;
  termId: string;
  week: string;
  subjectId: string;
  classId: string;
  status: "" | LessonPlanStatus;
};

export const NO_FILTERS: PlanFilters = {
  search: "",
  termId: "",
  week: "",
  subjectId: "",
  classId: "",
  status: "",
};

const STATUSES: readonly string[] = [
  "draft",
  "submitted",
  "returned",
  "reviewed",
  "ready",
];

/**
 * Filters read back from storage: each known field kept when it is a string (status only when it is a real status),
 * anything else dropped, so a stale or edited value can't break the page.
 */
export function parsePlanFilters(raw: string): PlanFilters {
  let saved: unknown;
  try {
    saved = JSON.parse(raw);
  } catch {
    return NO_FILTERS;
  }
  if (!saved || typeof saved !== "object") return NO_FILTERS;
  const out: PlanFilters = { ...NO_FILTERS };
  for (const key of Object.keys(NO_FILTERS) as (keyof PlanFilters)[]) {
    const value = (saved as Record<string, unknown>)[key];
    if (typeof value === "string") (out as Record<string, string>)[key] = value;
  }
  if (!STATUSES.includes(out.status)) out.status = "";
  return out;
}

// The To review tab loads only plans waiting for this person's review (useLessonPlans' "review" scope), so it shows them
// all, as the All tab does.
const inTab = (plan: LessonPlan, tab: PlanTab, uid: string) =>
  tab === "all" || tab === "review"
    ? true
    : tab === "mine"
      ? plan.teacherId === uid
      : plan.teacherId !== uid;

const matchesSearch = (plan: LessonPlan, search: string) => {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return [
    plan.title,
    plan.subjectName,
    plan.teacherName,
    ...plan.classNames,
  ].some((t) => t?.toLowerCase().includes(q));
};

/** The plans one tab shows with these filters, in the order loaded (newest first lesson first). */
export function visiblePlans(
  plans: readonly LessonPlan[],
  tab: PlanTab,
  uid: string,
  f: PlanFilters,
): LessonPlan[] {
  return plans.filter(
    (p) =>
      inTab(p, tab, uid) &&
      (!f.termId || p.termId === f.termId) &&
      (!f.week || String(p.week) === f.week) &&
      (!f.subjectId || p.subjectId === f.subjectId) &&
      (!f.classId || p.classIds.includes(f.classId)) &&
      (!f.status || p.status === f.status) &&
      matchesSearch(p, f.search),
  );
}

type Option = { value: string; label: string };

const sortedOptions = (entries: Map<string, string>): Option[] =>
  [...entries]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { numeric: true }),
    );

/** The filters' choices, from the plans loaded (so a filter never offers a value with no plans). */
export function filterOptions(plans: readonly LessonPlan[]) {
  const terms = new Map<string, string>();
  const subjects = new Map<string, string>();
  const classes = new Map<string, string>();
  const weeks = new Set<number>();
  for (const p of plans) {
    terms.set(p.termId, p.termName);
    subjects.set(p.subjectId, p.subjectName);
    p.classIds.forEach((id, i) => classes.set(id, p.classNames[i] ?? id));
    if (p.week > 0) weeks.add(p.week);
  }
  return {
    terms: sortedOptions(terms),
    subjects: sortedOptions(subjects),
    classes: sortedOptions(classes),
    weeks: [...weeks]
      .sort((a, b) => a - b)
      .map((w) => ({ value: String(w), label: `Week ${w}` })),
  };
}

/** "Mon 14 Sep 2026" for a stored date, or a dash. */
export function shortDate(iso: string | undefined): string {
  if (!iso) return "—";
  const date = new Date(`${iso}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

/** "5A, 5B" with at most three names and a count for the rest. */
export function classList(names: readonly string[]): string {
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
}
