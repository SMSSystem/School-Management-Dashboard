import { forwardRef, type ReactNode } from "react";
import { KeyRound } from "lucide-react";
import PublicPageShell from "@/components/PublicPageShell";

// The card every signed-out page shares (the login page, Set a new password, and the forgot-password pages): the page
// frame, a picture tile (a key icon unless `media` gives a school logo), and a heading that can take focus, so each
// step change moves screen-reader and keyboard focus to the new step's heading. `top` sits above the tile, such as the
// login form's Back button.

type Props = {
  title: string;
  intro?: ReactNode;
  media?: ReactNode;
  top?: ReactNode;
  children: ReactNode;
};

const PublicCard = forwardRef<HTMLHeadingElement, Props>(function PublicCard(
  { title, intro, media, top, children },
  headingRef,
) {
  return (
    <PublicPageShell className="py-8">
      <div className="w-full max-w-105 animate-login-card">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl px-[clamp(1.25rem,5vw,2.5rem)] py-10">
          {top}
          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">
              {media ?? (
                <KeyRound
                  className="w-7 h-7 text-slate-500"
                  aria-hidden="true"
                />
              )}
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
/** A field's label, and the error under a field (red-600 keeps 4.5:1 on white; red-500 did not). */
export const PUBLIC_LABEL_CLS =
  "block text-sm font-semibold text-slate-700 mb-1.5";
export const PUBLIC_ERROR_CLS = "mt-1.5 text-xs text-red-600";
/** The box for a form-wide error, such as a failed sign-in. */
export const PUBLIC_ALERT_CLS =
  "bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5";
