import { type AnimationEvent, useEffect, useRef, useState } from "react";
import { PaintBucket, RotateCcw } from "lucide-react";
import { LaptopFrame, PhoneFrame } from "./DeviceFrame";
import { SectionHeader } from "./Headings";
import { MockButton } from "./mocks/MockButton";
import { MockMark } from "./mocks/MockMark";
import { MockRow } from "./mocks/MockRow";
import { MockStatus } from "./mocks/MockStatus";
import { MockWindow } from "./mocks/MockWindow";
import { useInView } from "../hooks/useInView";
import { markLabel, register } from "../content";

// The live register (LANDING_REDESIGN_SPEC.md, 7.3, LR39): an HTML-and-CSS copy of the app's general attendance
// register being marked. The session is filled with Present through the column's Fill picker and its "Fill 8"
// confirm, three marks change, and the save message appears, in about 4.5 seconds.
//
// Keep it true: it copies the demo school's register (the reference is the LR-C2 capture,
// internal/regarding-landing-redesign/lr-c2-steps/raw/step-register-*.png). Re-check it whenever the register's look,
// labels or marks change (scenes/(dashboard)/attendance/general, components/attendance/FillColumnButton.tsx and
// FillConfirmDialog.tsx). The mark letters and names come from the app (content/register.ts).
//
// How it plays: CSS keyframes in landing-motion.css ("Live register"), started by `data-state="playing"`; no timers.
// - The prerendered HTML is the final state, so without JavaScript, and with reduced motion, the register is simply
//   marked and saved. With JavaScript and motion allowed, `html.js` CSS shows the empty register from the first paint,
//   so no mark flashes in and out before it plays.
// - It plays once, the first time it is well on screen. When the save message's animation ends, the state is "done"
//   and a Replay button appears; Replay remounts the mock (its `key`), which restarts every animation, and focus stays
//   on the button. There is no Replay with reduced motion.
// - `data-state` is set only by effects and events, so the first render matches the prerendered HTML (7.9).
// - `still` is the error fallback (SectionBoundary): the final state with no effects.
export default function LiveRegister({ still = false }: { still?: boolean }) {
  const [ref, seen] = useInView<HTMLDivElement>(
    "0px 0px -25% 0px",
    false,
    true,
  );
  const [state, setState] = useState<"playing" | "done" | undefined>(
    still ? "done" : undefined,
  );
  const [run, setRun] = useState(0);
  const [canReplay, setCanReplay] = useState(false);
  const replayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (still || !seen) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    setState(reduced ? "done" : "playing");
  }, [seen, still]);

  const onAnimationEnd = (e: AnimationEvent) => {
    if (e.animationName !== "ld-reg-saved") return;
    setState("done");
    setCanReplay(
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  };

  const replay = () => {
    if (state !== "done") return;
    setRun((n) => n + 1);
    setState("playing");
    replayRef.current?.focus();
  };

  const playing = state === "playing";
  return (
    <section
      id="register"
      aria-labelledby="register-title"
      className="mx-auto max-w-[75rem] px-6 pt-8 pb-24 lg:px-10 lg:pb-32"
    >
      <SectionHeader
        id="register-title"
        kicker={register.kicker}
        title={register.title}
        align="center"
      >
        <p className="mx-auto mt-5 max-w-2xl text-lead text-pretty text-muted">
          {register.body}
        </p>
      </SectionHeader>
      <div
        ref={ref}
        className="ld-register mt-12"
        data-state={state}
        onAnimationEnd={onAnimationEnd}
      >
        <div role="img" aria-label={register.description}>
          <div aria-hidden="true" className="ld-reg-phone md:hidden">
            <PhoneFrame>
              <RegisterMock key={run} compact />
            </PhoneFrame>
          </div>
          <div
            aria-hidden="true"
            className="ld-reg-laptop mx-auto hidden max-w-2xl md:block"
          >
            <LaptopFrame>
              <RegisterMock key={run} />
            </LaptopFrame>
          </div>
        </div>
        {/* Replay's room is held from the first paint with JavaScript on, so the page below never moves when it appears
            (CLS). With reduced motion there is no Replay and no room for it. */}
        <p className="mt-6 text-center motion-reduce:hidden js:min-h-11">
          {canReplay && (
            <button
              ref={replayRef}
              type="button"
              onClick={replay}
              aria-label={register.replayLabel}
              aria-disabled={playing || undefined}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface-2 px-5 font-ui font-semibold text-fg hover:border-primary aria-disabled:opacity-60"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              {register.replay}
            </button>
          )}
        </p>
      </div>
    </section>
  );
}

// The register itself. `compact` (phones) leaves out the week line, as the app's narrow layout keeps only the names
// and the marks.
// The three marks that change after the fill, in order (their delays are in landing-motion.css).
const CHANGES = ["ld-reg-x1", "ld-reg-x2", "ld-reg-x3"];
const changed = register.students
  .filter((s) => s.mark !== "P")
  .map((s) => s.name);

function RegisterMock({ compact = false }: { compact?: boolean }) {
  const { students } = register;
  return (
    <MockWindow
      title={register.pageTitle}
      subtitle={`${register.className} (${students.length})`}
      className={compact ? "pt-9" : ""}
    >
      {!compact && (
        <p className="mt-3 text-sm font-semibold">{register.week}</p>
      )}
      <div className="mt-3 rounded-md border border-line px-3">
        <div className="flex items-end justify-between gap-3 py-2">
          <span className="text-sm font-semibold">
            {register.studentHeader}
          </span>
          <span className="relative flex flex-col items-center text-xs text-muted">
            <span className="font-semibold text-fg">
              {register.day} {register.date}
            </span>
            <span>{register.session}</span>
            <MockButton className="ld-reg-fill mt-1">
              <PaintBucket className="size-3" aria-hidden="true" />
              {register.fill}
            </MockButton>
            {/* The column's picker, then the confirm, as in the app; both hidden once the register is saved. */}
            <span className="ld-reg-picker absolute top-full right-0 z-10 mt-1 w-36 rounded-md border border-line bg-surface-2 p-2 text-center shadow-raised">
              <span className="block text-xs text-muted">
                {register.fillAs}
              </span>
              <span className="ld-att ld-att-P ld-reg-option mt-1.5 w-full justify-start px-2">
                {register.fillWith} — {markLabel(register.fillWith)}
              </span>
            </span>
            <span className="ld-reg-confirm absolute top-full right-0 z-10 mt-1 flex w-36 justify-end gap-1.5 rounded-md border border-line bg-surface-2 p-2 shadow-raised">
              <MockButton>{register.cancel}</MockButton>
              <MockButton primary>
                {register.fill} {students.length}
              </MockButton>
            </span>
          </span>
        </div>
        {students.map((s) => (
          <MockRow key={s.name} label={s.name} className="ld-reg-row">
            <span className="relative size-8 shrink-0">
              <MockMark className="absolute inset-0" />
              <MockMark mark="P" className="ld-reg-p absolute inset-0" />
              {s.mark !== "P" && (
                <MockMark
                  mark={s.mark}
                  className={`ld-reg-x ${CHANGES[changed.indexOf(s.name)]} absolute inset-0`}
                />
              )}
            </span>
          </MockRow>
        ))}
      </div>
      <MockStatus className="ld-reg-saved mt-3">{register.saved}</MockStatus>
    </MockWindow>
  );
}
