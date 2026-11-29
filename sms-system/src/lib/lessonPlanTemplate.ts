// The school's lesson plan template (LESSON_PLANS_FEATURE_SPEC.md section 6.1, L9 and O8): each section's heading,
// whether an optional section shows, and the three differentiation labels. Stored at
// institutions/{id}/lessonPlanSettings/template as { version, sections, updatedBy, updatedAt }; a school with no template
// uses the built-in one, version 0. Pure.

/** The sections, in the order a plan shows them. */
export const SECTION_KEYS = [
  "objectives",
  "keyConcepts",
  "priorKnowledge",
  "activities",
  "resources",
  "assessment",
  "differentiation",
  "homework",
  "notes",
  "reflection",
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

/** Sections a school may hide. The others always show. */
export const OPTIONAL_SECTIONS: readonly SectionKey[] = [
  "priorKnowledge",
  "differentiation",
  "homework",
  "notes",
  "reflection",
];

const DEFAULT_HEADINGS: Record<SectionKey, string> = {
  objectives: "Learning objectives",
  keyConcepts: "Key concepts",
  priorKnowledge: "Prior knowledge",
  activities: "Activities and procedures",
  resources: "Resources",
  assessment: "Assessment",
  differentiation: "Differentiation",
  homework: "Homework and follow-up",
  notes: "Notes",
  reflection: "Reflection",
};

export type DifferentiationLabels = {
  ready: string;
  nearReady: string;
  notReady: string;
};

const DEFAULT_DIFFERENTIATION_LABELS: DifferentiationLabels = {
  ready: "Ready",
  nearReady: "Near ready",
  notReady: "Not ready",
};

export const TEMPLATE_HEADING_MAX = 60;

export type SectionSetting = { heading: string; shown: boolean };

export type PlanTemplate = {
  version: number;
  /** When the template was last saved (0 for the built-in one): a plan confirmed after it isn't outdated by it. */
  updatedAtMs: number;
  sections: Record<SectionKey, SectionSetting>;
  differentiationLabels: DifferentiationLabels;
};

/** A section's own name, which never changes, so a renamed heading can still be told apart (the template page's labels). */
export const sectionName = (key: SectionKey) => DEFAULT_HEADINGS[key];

export const DEFAULT_TEMPLATE: PlanTemplate = {
  version: 0,
  updatedAtMs: 0,
  sections: Object.fromEntries(
    SECTION_KEYS.map((k) => [k, { heading: DEFAULT_HEADINGS[k], shown: true }]),
  ) as Record<SectionKey, SectionSetting>,
  differentiationLabels: DEFAULT_DIFFERENTIATION_LABELS,
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

const text = (v: unknown, fallback: string) =>
  typeof v === "string" && v.trim()
    ? v.trim().slice(0, TEMPLATE_HEADING_MAX)
    : fallback;

/**
 * The template as the app uses it, from the stored document (or none): every section present, unknown keys dropped,
 * blank headings back to the built-in ones, and required sections always shown.
 */
export function mergeTemplate(doc: unknown): PlanTemplate {
  if (!isRecord(doc)) return DEFAULT_TEMPLATE;
  const stored = isRecord(doc.sections) ? doc.sections : {};
  const sections = {} as Record<SectionKey, SectionSetting>;
  for (const key of SECTION_KEYS) {
    const s = isRecord(stored[key]) ? stored[key] : {};
    sections[key] = {
      heading: text(s.heading, DEFAULT_HEADINGS[key]),
      shown: OPTIONAL_SECTIONS.includes(key) ? s.shown !== false : true,
    };
  }
  const diff = isRecord(stored.differentiation) ? stored.differentiation : {};
  const saved = doc.updatedAt as { toMillis?: () => number } | undefined;
  const labels = isRecord(diff.labels) ? diff.labels : {};
  return {
    version:
      typeof doc.version === "number" &&
      Number.isInteger(doc.version) &&
      doc.version >= 0
        ? doc.version
        : 0,
    updatedAtMs: typeof saved?.toMillis === "function" ? saved.toMillis() : 0,
    sections,
    differentiationLabels: {
      ready: text(labels.ready, DEFAULT_DIFFERENTIATION_LABELS.ready),
      nearReady: text(
        labels.nearReady,
        DEFAULT_DIFFERENTIATION_LABELS.nearReady,
      ),
      notReady: text(labels.notReady, DEFAULT_DIFFERENTIATION_LABELS.notReady),
    },
  };
}

export type TemplateErrors = Partial<Record<SectionKey | "labels", string>>;

/** What is wrong with a template being edited, by section; empty when it can be saved. */
export function validateTemplate(t: PlanTemplate): TemplateErrors {
  const errors: TemplateErrors = {};
  const tooLong = (s: string) => s.trim().length > TEMPLATE_HEADING_MAX;
  for (const key of SECTION_KEYS) {
    const heading = t.sections[key].heading.trim();
    if (!heading) errors[key] = "Enter a heading.";
    else if (tooLong(heading))
      errors[key] =
        `A heading can be at most ${TEMPLATE_HEADING_MAX} characters.`;
    else if (!t.sections[key].shown && !OPTIONAL_SECTIONS.includes(key))
      errors[key] = "This section always shows.";
  }
  const labels = Object.values(t.differentiationLabels);
  if (labels.some((l) => !l.trim()) || labels.some(tooLong))
    errors.labels = `Each label needs 1 to ${TEMPLATE_HEADING_MAX} characters.`;
  return errors;
}

/** The stored `sections` map for a template (the caller adds version, updatedBy and updatedAt). */
export function templateSections(t: PlanTemplate): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of SECTION_KEYS) {
    out[key] = {
      heading: t.sections[key].heading.trim(),
      shown: t.sections[key].shown,
      ...(key === "differentiation"
        ? {
            labels: {
              ready: t.differentiationLabels.ready.trim(),
              nearReady: t.differentiationLabels.nearReady.trim(),
              notReady: t.differentiationLabels.notReady.trim(),
            },
          }
        : {}),
    };
  }
  return out;
}

/**
 * The template version a plan is saved with: the school's current one, but never lower than the plan already holds,
 * so a template that failed to load (version 0) can't make a saved plan look outdated.
 */
export const savedTemplateVersion = (
  planVersion: number | undefined,
  current: number,
) => Math.max(planVersion ?? 0, current);

/** Whether a section shows: always for a required one, when the school shows it, or when this plan already has content there. */
export const sectionShown = (
  t: PlanTemplate,
  key: SectionKey,
  hasContent: boolean,
) => t.sections[key].shown || hasContent;
