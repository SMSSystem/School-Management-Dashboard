import { useState, type MouseEvent, type ReactNode } from "react";
import { createModuleLoader } from "@/lib/moduleLoader";
import {
  leavingText,
  openOutside,
  shouldConfirmLeaving,
  type LeavingSource,
} from "@/lib/outsideLinks";

// Loaded only around a `leaving` link (lib/moduleLoader.ts). The dialog reads the signed-in site name
// (hooks/useSiteName.ts -> AuthContext -> Firebase), so a static import would put Firebase into every page that shows
// an outside link, including the public landing page (src/landing/), which must never load it. It starts loading when
// the pointer comes over the link, the link gets focus or a finger touches it, so it's normally ready by the click.
// If it can't be downloaded, the link works as a plain one (below) rather than showing the page's error screen.
const leavingDialog = createModuleLoader(
  () => import("@/components/LeavingDialog"),
);

// Every link to another site goes through this component, so they all open in a new tab cut off from this page
// (rel="noopener noreferrer"), and screen readers hear that they open a new tab. Add new outside links here, never as a
// bare <a target="_blank">.
//
// `leaving` asks first, with the "You're leaving" dialog (components/LeavingDialog.tsx). It's set where a link's
// address isn't ours to vouch for: links a teacher typed on a lesson note, and the changelog link, which goes to
// GitHub. Without it the link opens at once (the sign-in page's footer, whose addresses are fixed in the code).
//
// What `leaving` catches: a plain click, a click with Ctrl, Cmd, Shift or Alt, and a middle click, all of which would
// otherwise open the site straight away. What still gets past, by design of the browser: "Open link in new tab" from
// the right-click menu, and dragging the link to the tab bar. The dialog is a check, not a wall.

export default function OutsideLink({
  href,
  leaving,
  className,
  ariaLabel,
  children,
}: {
  href: string;
  /** Ask with the "You're leaving" dialog first, saying where the link came from. */
  leaving?: LeavingSource;
  className?: string;
  /** A full accessible name, when the visible content isn't text; it should say it opens a new tab. */
  ariaLabel?: string;
  children: ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  const preload = leaving ? () => void leavingDialog.load() : undefined;

  const ask = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!leaving || !shouldConfirmLeaving(e)) return;
    // The check couldn't be downloaded: let the browser follow the link itself, as an unchecked link does.
    if (leavingDialog.state() === "failed") return;
    // Stop the browser following the link (in this tab, a new tab or a new window); the dialog decides.
    e.preventDefault();
    if (leavingDialog.state() === "ready") return setAsking(true);
    // Still downloading: show the check once it's here. If it fails now, open the site while the click still counts
    // as the person's own; a browser that blocks that leaves the next click to go straight through (state "failed").
    void leavingDialog.load().then((dialog) => {
      if (dialog) setAsking(true);
      else openOutside(href);
    });
  };

  const Dialog = asking ? leavingDialog.value() : null;

  return (
    <>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={ariaLabel}
        onClick={ask}
        onAuxClick={ask}
        onPointerEnter={preload}
        onFocus={preload}
        onTouchStart={preload}
        className={className}
      >
        {children}
        {!ariaLabel && <span className="sr-only"> {leavingText.newTab}</span>}
      </a>
      {Dialog && leaving && (
        <Dialog
          url={href}
          source={leaving}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}
