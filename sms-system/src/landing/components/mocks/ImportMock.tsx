import { FileSpreadsheet } from "lucide-react";
import { MockButton } from "./MockButton";
import { MockChip } from "./MockChip";
import { MockScore } from "./MockScore";
import { MockStatus } from "./MockStatus";
import { MockWindow } from "./MockWindow";
import { importData } from "../../content";

// The import mock (LANDING_REDESIGN_SPEC.md 7.6, LR41): the app's Import Data page taking a Gradebook file. The
// score check flags one row, the score is fixed and the file goes in again, then the summary, Commit import, and the
// done line. Copied from scenes/(dashboard)/import (UploadStep.tsx, SummaryStep.tsx, DoneStep.tsx); landingContent.test.ts
// fails when that wording changes. Only the Student, Column and Score columns are drawn, so it fits a 320px phone.
//
// Its animation is in landing-motion.css ("Import mock"). The final state (no JavaScript, reduced motion, the error
// fallback) is the fixed sheet and the done line. The error and the summary share one grid cell with the done line,
// so nothing below moves while they come and go.
export function ImportMock() {
  const { mock } = importData;
  return (
    <MockWindow title={mock.title} subtitle={mock.subtitle}>
      <MockChip className="ld-imp-file mt-3">
        <FileSpreadsheet className="size-3.5" aria-hidden="true" />
        {mock.file}
      </MockChip>
      <div className="mt-3 rounded-md border border-line px-3">
        <div className="ld-imp-grid py-2 text-xs font-semibold text-muted">
          {mock.headers.map((h) => (
            <span key={h}>{h}</span>
          ))}
        </div>
        {mock.rows.map((r) => (
          <div
            key={r.name}
            className="ld-imp-row ld-imp-grid border-t border-line py-1.5 text-sm"
          >
            <span className="truncate">{r.name}</span>
            <span className="truncate text-muted">{mock.column}</span>
            <span className="relative justify-self-end">
              {r.typed === undefined ? (
                <MockScore>{r.score}</MockScore>
              ) : (
                <>
                  <MockScore className="ld-imp-bad">{r.typed}</MockScore>
                  <MockScore className="ld-imp-fixed absolute inset-0">
                    {r.score}
                  </MockScore>
                </>
              )}
            </span>
          </div>
        ))}
      </div>
      <div className="ld-imp-stack mt-3">
        <div className="ld-imp-error rounded-md px-2.5 py-1.5 text-xs font-semibold">
          <p>{mock.errorsLine}</p>
          <p className="mt-1 font-normal">{mock.error}</p>
        </div>
        <div className="ld-imp-summary flex flex-wrap items-center justify-between gap-2 text-xs">
          <p>{mock.summary}</p>
          <MockButton primary className="ld-imp-commit">
            {mock.commit}
          </MockButton>
        </div>
        <MockStatus className="ld-imp-done">{mock.done}</MockStatus>
      </div>
    </MockWindow>
  );
}
