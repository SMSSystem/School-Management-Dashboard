import { ArrowRight, Check } from "lucide-react";
import { MockChip } from "./MockChip";
import { MockScore } from "./MockScore";
import { MockWindow } from "./MockWindow";
import { workflows } from "../../content";

// An online exam's attempt marked by Auto-Grade (components/forms/exam/OnlineExamFields.tsx and the exam's results).
// On open each answer gets its mark, the total shows, then a chip slides off toward the Gradebook.
const DELAYS = ["ld-wf-d1", "ld-wf-d2", "ld-wf-d3", "ld-wf-d4"];

export function ExamMock() {
  const m = workflows.mocks.exam;
  const got = m.answers.reduce((sum, a) => sum + a.got, 0);
  const of = m.answers.reduce((sum, a) => sum + a.of, 0);
  return (
    <MockWindow title={m.title} subtitle={m.subtitle}>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {m.chips.map((chip) => (
          <MockChip key={chip}>{chip}</MockChip>
        ))}
      </div>
      <div className="mt-3 rounded-md border border-line px-2.5">
        {m.answers.map((a, i) => (
          <div
            key={a.question}
            className="flex items-center justify-between gap-2 border-t border-line py-1.5 first:border-t-0"
          >
            <span className="truncate text-sm">{a.question}</span>
            <MockScore className={`ld-wf-x ${DELAYS[i]} shrink-0`}>
              <Check className="size-3" aria-hidden="true" />
              {a.got} / {a.of}
            </MockScore>
          </div>
        ))}
      </div>
      <p className="mt-3 flex items-center justify-between gap-2 text-sm font-semibold">
        <span className="flex items-center gap-2">
          {m.score}
          <MockScore className="ld-wf-x ld-wf-d5">
            {got} / {of}
          </MockScore>
        </span>
        <MockChip className="ld-wf-slide ld-wf-d6">
          <ArrowRight className="size-3" aria-hidden="true" />
          {m.sentTo}
        </MockChip>
      </p>
    </MockWindow>
  );
}
