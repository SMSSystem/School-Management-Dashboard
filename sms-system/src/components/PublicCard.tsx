import { forwardRef, type ReactNode } from "react";
import { KeyRound } from "lucide-react";
import PublicPageShell from "@/components/PublicPageShell";

// The card the signed-out password pages share: the login page's frame and card, a key icon, and a heading that can
// take focus, so each step change moves screen-reader and keyboard focus to the new step's heading.

type Props = {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
};

const PublicCard = forwardRef<HTMLHeadingElement, Props>(function PublicCard(
  { title, intro, children },
  headingRef,
) {
  return (
    <PublicPageShell className="py-8">
      <div className="w-full max-w-105 animate-login-card">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl px-[clamp(1.25rem,5vw,2.5rem)] py-10">
          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center">
              <KeyRound className="w-7 h-7 text-slate-500" aria-hidden="true" />
            </div>
          </div>
          <div className="text-center mb-6">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="text-2xl font-bold text-slate-900 leading-tight mb-1.5 outline-none"
            >
              {title}
            </h1>
            {intro && <div className="text-slate-600 text-sm">{intro}</div>}
          </div>
          {children}
        </div>
      </div>
    </PublicPageShell>
  );
});

export default PublicCard;

/** Primary and secondary buttons and links on the public password pages, at least 44 px tall. */
export const PUBLIC_PRIMARY_CLS =
  "w-full min-h-11 py-2.5 rounded-lg font-semibold text-white text-sm tracking-wide bg-slate-900 hover:bg-slate-800 shadow-sm transition-colors disabled:bg-slate-400 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40 focus-visible:ring-offset-2";
export const PUBLIC_SECONDARY_CLS =
  "w-full min-h-11 inline-flex items-center justify-center py-2.5 rounded-lg font-semibold text-slate-700 text-sm border border-slate-300 bg-white hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40 focus-visible:ring-offset-2";
export const PUBLIC_INPUT_CLS =
  "w-full min-h-11 px-3.5 py-2.5 rounded-lg border text-slate-900 text-sm placeholder:text-slate-500 outline-none bg-slate-50 focus:border-slate-500 focus:ring-2 focus:ring-slate-900/10";
