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

// The filters that narrow each other (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL19): each lists only the values that have
// plans matching the other three. Search and status narrow the list but not these choices.
type LinkedFilter = "termId" | "week" | "subjectId" | "classId";
const LINKED: readonly LinkedFilter[] = [
  "termId",
  "subjectId",
  "classId",
  "week",
];
const FIELD_MATCH: Record<
  LinkedFilter,
  (p: LessonPlan, value: string) => boolean
> = {
  termId: (p, v) => p.termId === v,
  week: (p, v) => String(p.week) === v,
  subjectId: (p, v) => p.subjectId === v,
  classId: (p, v) => p.classIds.includes(v),
};

/** Does the plan match the linked filters, leaving out `skip` (the one whose options are being worked out)? */
const matchesLinked = (p: LessonPlan, f: PlanFilters, skip?: LinkedFilter) =>
  LINKED.every((k) => k === skip || !f[k] || FIELD_MATCH[k](p, f[k]));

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
      matchesLinked(p, f) &&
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

/** One filter's values and labels, from the plans that match the other linked filters. */
function linkedValues(
  plans: readonly LessonPlan[],
  f: PlanFilters,
  field: LinkedFilter,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of plans) {
    if (!matchesLinked(p, f, field)) continue;
    if (field === "termId") out.set(p.termId, p.termName);
    else if (field === "subjectId") out.set(p.subjectId, p.subjectName);
    else if (field === "week") {
      if (p.week > 0) out.set(String(p.week), `Week ${p.week}`);
    } else p.classIds.forEach((id, i) => out.set(id, p.classNames[i] ?? id));
  }
  return out;
}

/**
 * The filters' choices, from the plans loaded (so a filter never offers a value with no plans), each narrowed by the
 * other linked filters. A chosen value stays listed even when it no longer fits (a remembered filter, another tab), so
 * the menu shows what is filtering the list and it can be cleared.
 */
export function filterOptions(
  plans: readonly LessonPlan[],
  f: PlanFilters = NO_FILTERS,
) {
  const options = (field: LinkedFilter) => {
    const values = linkedValues(plans, f, field);
    const chosen = f[field];
    if (chosen && !values.has(chosen))
      values.set(
        chosen,
        linkedValues(plans, NO_FILTERS, field).get(chosen) ?? chosen,
      );
    return values;
  };
  const weeks = options("week");
  return {
    terms: sortedOptions(options("termId")),
    subjects: sortedOptions(options("subjectId")),
    classes: sortedOptions(options("classId")),
    weeks: [...weeks]
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([value, label]) => ({ value, label })),
  };
}

/**
 * The filters after one or more were changed: any other linked filter whose value no longer has plans goes back to
 * All, one at a time in the order term, subject, class, week (clearing one widens the rest). The changed ones are
 * kept. Nothing is cleared while no plans are loaded.
 */
export function fitPlanFilters(
  plans: readonly LessonPlan[],
  f: PlanFilters,
  changed: readonly string[],
): PlanFilters {
  if (plans.length === 0) return f;
  let out = f;
  for (;;) {
    const misfit = LINKED.find(
      (k) =>
        !changed.includes(k) &&
        !!out[k] &&
        !linkedValues(plans, out, k).has(out[k]),
    );
    if (!misfit) return out;
    out = { ...out, [misfit]: "" };
  }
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
