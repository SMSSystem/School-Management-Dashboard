import { MockScore } from "./MockScore";
import { MockStatus } from "./MockStatus";
import { MockWindow } from "./MockWindow";
import { workflows } from "../../content";

// The Gradebook grid (scenes/(dashboard)/list/gradebook/GradebookTable.tsx): one subject, class and term, a column
// per piece of work with its weight. On open the scores fill row by row, then the weights line shows.
const DELAYS = ["ld-wf-d1", "ld-wf-d2", "ld-wf-d3"];

export function GradebookMock() {
  const m = workflows.mocks.gradebook;
  return (
    <MockWindow title={m.title} subtitle={m.subtitle}>
      <div className="ld-gb mt-3 rounded-md border border-line px-2.5 text-sm">
        <div className="ld-gb-row py-1.5 font-semibold">
          <span>{m.student}</span>
          {m.columns.map((c) => (
            <span key={c.label} className="text-center">
              <span className="block">{c.label}</span>
              <span className="block text-xs font-normal text-muted">
                {c.weight}%
              </span>
            </span>
          ))}
        </div>
        {m.rows.map((r, i) => (
          <div key={r.name} className="ld-gb-row border-t border-line py-1.5">
            <span className="truncate">{r.name}</span>
            {r.scores.map((s, j) => (
              <MockScore
                key={m.columns[j].label}
                className={`ld-wf-x ${DELAYS[i]}`}
              >
                {s}/{m.columns[j].outOf}
              </MockScore>
            ))}
          </div>
        ))}
      </div>
      <MockStatus className="ld-wf-x ld-wf-d4 mt-3">{m.status}</MockStatus>
    </MockWindow>
  );
}
