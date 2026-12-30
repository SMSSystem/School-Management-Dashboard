import { MockChip } from "./MockChip";
import { MockScore } from "./MockScore";
import { MockWindow } from "./MockWindow";
import { workflows } from "../../content";

// An assignment being graded with its rubric (scenes/(dashboard)/list/assignments/[id]/RubricSection.tsx and the Grade
// dialog's rubric levels). On open a level is picked on each criterion, then the score shows.
const DELAYS = ["ld-wf-d1", "ld-wf-d2", "ld-wf-d3"];

export function AssignmentMock() {
  const m = workflows.mocks.assignment;
  const total = m.criteria.reduce((sum, c) => sum + c.levels[c.picked], 0);
  return (
    <MockWindow title={m.title} subtitle={m.subtitle}>
      <div className="mt-2">
        <MockChip>{m.type}</MockChip>
      </div>
      <p className="mt-3 text-sm font-semibold">{m.rubric}</p>
      <div className="mt-1.5 rounded-md border border-line px-2.5">
        {m.criteria.map((c, i) => (
          <div
            key={c.name}
            className="flex items-center justify-between gap-2 border-t border-line py-1.5 first:border-t-0"
          >
            <span className="truncate text-sm">{c.name}</span>
            <span className="flex gap-1">
              {c.levels.map((points, j) => (
                <span key={points} className="relative">
                  <MockScore className="min-w-8">{points}</MockScore>
                  {j === c.picked && (
                    <MockScore
                      className={`ld-wf-picked ld-wf-x ${DELAYS[i]} absolute inset-0 min-w-8`}
                    >
                      {points}
                    </MockScore>
                  )}
                </span>
              ))}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 flex items-center justify-between text-sm font-semibold">
        {m.score}
        <MockScore className="ld-wf-x ld-wf-d4 min-w-16">
          {total} / {m.outOf}
        </MockScore>
      </p>
    </MockWindow>
  );
}
