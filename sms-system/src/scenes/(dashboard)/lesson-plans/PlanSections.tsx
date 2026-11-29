import type { ReactNode } from "react";
import OutsideLink from "@/components/OutsideLink";
import { ACTIVITY_PHASES } from "@/lib/lessonPlanForm";
import type { LessonPlanBodyDocument } from "@/types/lessonPlans";
import type { PlanTemplate, SectionKey } from "@/lib/lessonPlanTemplate";

// A plan's sections, read only, in the order a teacher plans a lesson (LESSON_PLANS_FEATURE_SPEC.md section 3.2), under
// the school template's headings. Empty optional sections are left out, and a section the school hides still shows
// when this plan has content there; web links open through the "You're leaving" dialog.

type SectionProps = { body: LessonPlanBodyDocument; template: PlanTemplate };

const heading = (t: PlanTemplate, key: SectionKey) => t.sections[key].heading;

const PHASE_LABEL = Object.fromEntries(
  ACTIVITY_PHASES.map((p) => [p.value, p.label]),
);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 break-inside-avoid">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const Text = ({ value }: { value: string }) => (
  <p className="whitespace-pre-line text-sm leading-relaxed">{value}</p>
);

const Bullets = ({ items }: { items: readonly string[] }) => (
  <ul className="list-disc space-y-1 pl-5 text-sm">
    {items.map((item, i) => (
      <li key={i}>{item}</li>
    ))}
  </ul>
);

function Activities({ body, template }: SectionProps) {
  const total = body.activities.reduce((sum, a) => sum + (a.minutes || 0), 0);
  return (
    <Section title={heading(template, "activities")}>
      <ol className="flex flex-col gap-3">
        {body.activities.map((a, i) => (
          <li
            key={i}
            className="rounded-md border border-gray-200 p-3 text-sm dark:border-gray-700"
          >
            <p className="font-medium">
              {a.title}
              <span className="ml-2 font-normal text-gray-500 dark:text-gray-400">
                {PHASE_LABEL[a.phase] ?? a.phase}
                {a.minutes ? ` · ${a.minutes} min` : ""}
              </span>
            </p>
            {a.description && (
              <p className="mt-1 whitespace-pre-line text-gray-700 dark:text-gray-200">
                {a.description}
              </p>
            )}
          </li>
        ))}
      </ol>
      {total > 0 && (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Total: {total} minutes
        </p>
      )}
    </Section>
  );
}

function Resources({ body, template }: SectionProps) {
  if (body.materials.length === 0 && body.links.length === 0) return null;
  return (
    <Section title={heading(template, "resources")}>
      {body.materials.length > 0 && <Bullets items={body.materials} />}
      {body.links.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {body.links.map((link, i) => (
            <li key={i}>
              <OutsideLink
                href={link.url}
                leaving="lesson-plan"
                className="text-sky-700 underline dark:text-sky-300"
              >
                {link.label || link.url}
              </OutsideLink>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Differentiation({ body, template }: SectionProps) {
  const d = body.differentiation;
  const labels = template.differentiationLabels;
  const rows = [
    [labels.ready, d.ready],
    [labels.nearReady, d.nearReady],
    [labels.notReady, d.notReady],
  ].filter(([, text]) => text);
  if (rows.length === 0) return null;
  return (
    <Section title={heading(template, "differentiation")}>
      <dl className="grid gap-2 text-sm sm:grid-cols-[max-content_1fr] sm:gap-x-4">
        {rows.map(([label, text]) => (
          <div key={label} className="contents">
            <dt className="font-medium">{label}</dt>
            <dd className="whitespace-pre-line">{text}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

export default function PlanSections({
  body,
  template,
}: {
  body: LessonPlanBodyDocument | null;
  template: PlanTemplate;
}) {
  if (!body)
    return (
      <p className="text-sm italic text-gray-500 dark:text-gray-400">
        This plan has no sections yet.
      </p>
    );
  return (
    <div className="flex flex-col gap-6">
      <Section title={heading(template, "objectives")}>
        <Bullets items={body.objectives} />
      </Section>
      {body.keyConcepts.length > 0 && (
        <Section title={heading(template, "keyConcepts")}>
          <Bullets items={body.keyConcepts} />
        </Section>
      )}
      {body.priorKnowledge && (
        <Section title={heading(template, "priorKnowledge")}>
          <Text value={body.priorKnowledge} />
        </Section>
      )}
      {body.activities.length > 0 && (
        <Activities body={body} template={template} />
      )}
      <Resources body={body} template={template} />
      {(body.assessment.length > 0 || body.successCriteria) && (
        <Section title={heading(template, "assessment")}>
          {body.assessment.map((a, i) => (
            <p key={i} className="text-sm">
              <span className="font-medium">{a.method}</span>
              {a.description ? ` — ${a.description}` : ""}
            </p>
          ))}
          {body.successCriteria && (
            <Text value={`Success criteria: ${body.successCriteria}`} />
          )}
        </Section>
      )}
      <Differentiation body={body} template={template} />
      {body.homework.text && (
        <Section title={heading(template, "homework")}>
          <Text value={body.homework.text} />
        </Section>
      )}
      {body.notes && (
        <Section title={heading(template, "notes")}>
          <Text value={body.notes} />
        </Section>
      )}
    </div>
  );
}
