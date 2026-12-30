import { Link2 } from "lucide-react";
import { MockChip } from "./MockChip";
import { MockWindow } from "./MockWindow";
import { workflows } from "../../content";

// The lesson plan (scenes/(dashboard)/lesson-plans, its Resources and Homework sections; headings from
// src/lib/lessonPlanTemplate.ts). On open the linked resources appear one by one, then the homework.
const DELAYS = ["ld-wf-d1", "ld-wf-d2", "ld-wf-d3"];

export function PlanMock() {
  const m = workflows.mocks.plan;
  return (
    <MockWindow title={m.title} subtitle={m.subtitle}>
      <p className="mt-3 text-sm font-semibold">{m.resources}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {m.links.map((link, i) => (
          <MockChip key={link} className={`ld-wf-x ${DELAYS[i]}`}>
            <Link2 className="size-3 shrink-0" aria-hidden="true" />
            {link}
          </MockChip>
        ))}
      </div>
      <p className="mt-3 text-sm font-semibold">{m.homework}</p>
      <div className="mt-1.5">
        <MockChip className="ld-wf-x ld-wf-d4">
          <Link2 className="size-3 shrink-0" aria-hidden="true" />
          {m.homeworkLink}
        </MockChip>
      </div>
    </MockWindow>
  );
}
