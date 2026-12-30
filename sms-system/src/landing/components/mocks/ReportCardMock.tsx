import { MockChip } from "./MockChip";
import { MockRow } from "./MockRow";
import { MockScore } from "./MockScore";
import { MockWindow } from "./MockWindow";
import { workflows } from "../../content";

// A report card (src/components/reportCard/ReportCardPDF.tsx; its grades from src/lib/generateReportCard.ts). On open
// the subjects' grades appear, then the attendance and conduct lines.
const DELAYS = ["ld-wf-d1", "ld-wf-d2", "ld-wf-d3"];

export function ReportCardMock() {
  const m = workflows.mocks.reportCard;
  return (
    <MockWindow title={m.title} subtitle={m.subtitle}>
      <div className="mt-3 rounded-md border border-line px-2.5">
        <div className="flex justify-between gap-3 py-1.5 text-sm font-semibold">
          <span>{m.subject}</span>
          <span>{m.grade}</span>
        </div>
        {m.subjects.map((s, i) => (
          <MockRow key={s.name} label={s.name}>
            <MockScore className={`ld-wf-x ${DELAYS[i]} min-w-12`}>
              {s.grade}
            </MockScore>
          </MockRow>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {m.conduct.map((c) => (
          <MockChip key={c.label} className="ld-wf-x ld-wf-d4">
            {c.label}: {c.value}
          </MockChip>
        ))}
      </div>
    </MockWindow>
  );
}
