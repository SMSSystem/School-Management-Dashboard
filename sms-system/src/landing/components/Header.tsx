import { useEffect, useRef } from "react";
import { Menu, X } from "lucide-react";
import Brand from "./Brand";
import DemoLink from "./DemoLink";
import ThemeToggle from "./ThemeToggle";
import { LOGIN_URL, nav, ui } from "../content";

// The fixed header. Without JavaScript (and whenever the page is scrolled) it is one readable glass pill. With
// JavaScript, at the very top of the page, `data-at-top` splits it apart over the dark hero (styles in landing.css,
// "Header"), like deriv.be's header.
//
// The link for the section crossing the middle of the screen (`current`, from LandingPage) carries `aria-current` and
// an underline in the accent colour (LR12); over a section the menu does not link to, none does (LR27).
//
// Below 64rem the links live in a native <details> menu: it opens without JavaScript, and screen readers announce the
// summary as an expandable button. With JavaScript it also closes on Escape (focus returns to the button), when a link
// is chosen, and when the window grows to desktop width.
// The underline that marks the current link; Highlight in forced colours (landing-contrast.css).
const CURRENT =
  "aria-[current=true]:underline aria-[current=true]:decoration-accent aria-[current=true]:decoration-[0.1875rem] aria-[current=true]:underline-offset-[0.4em]";

export default function Header({
  atTop,
  current,
}: {
  atTop: boolean;
  current: string | null;
}) {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = (refocus: boolean) => {
      const el = menu.current;
      if (!el?.open) return;
      el.open = false;
      if (refocus) el.querySelector("summary")?.focus();
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") close(true);
    };
    const desktop = window.matchMedia("(min-width: 64rem)");
    const onWide = () => desktop.matches && close(false);
    document.addEventListener("keydown", onKey);
    desktop.addEventListener("change", onWide);
    return () => {
      document.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onWide);
    };
  }, []);

  const closeMenu = () => {
    if (menu.current) menu.current.open = false;
  };

  return (
    <header
      className="ld-header fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-3 lg:px-4 lg:pt-4"
      data-at-top={atTop}
    >
      <div className="ld-header-bar glass flex w-full items-center justify-between gap-4 rounded-full py-1.5 pr-2 pl-3">
        <Brand />

        {/* Desktop */}
        <nav
          aria-label={ui.mainNavLabel}
          className="ld-header-nav on-glass hidden items-center gap-1 rounded-full px-1.5 py-1 font-ui lg:flex"
        >
          {nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={item.href === `#${current}` ? "true" : undefined}
              className={`rounded-full px-3 py-2 font-medium whitespace-nowrap text-fg xl:px-4 motion-safe:transition-colors motion-safe:duration-200 hover:bg-surface-3 ${CURRENT}`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden lg:block">
            <ThemeToggle />
          </div>
          <a
            href={LOGIN_URL}
            className="ld-btn ld-btn-outline inline-flex min-h-11 px-4 text-sm whitespace-nowrap text-[var(--hdr-fg)] lg:px-5"
          >
            {ui.login}
          </a>
          <DemoLink className="ld-btn ld-btn-primary hidden min-h-11 px-5 text-sm lg:inline-flex" />

          {/* Phones and tablets */}
          <details ref={menu} className="ld-menu lg:hidden">
            <summary
              aria-label={ui.menuOpen}
              className="grid size-11 cursor-pointer place-items-center rounded-full text-[var(--hdr-fg)] [details[open]_&]:bg-surface-3 [details[open]_&]:text-fg"
            >
              <Menu
                className="size-6 [details[open]_&]:hidden"
                aria-hidden="true"
              />
              <X
                className="hidden size-6 [details[open]_&]:block"
                aria-hidden="true"
              />
            </summary>
            <div
              aria-label={ui.menuLabel}
              role="region"
              className="on-glass fixed inset-x-3 top-[4.75rem] max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-lg border border-line bg-surface-2 p-5 shadow-raised"
            >
              <nav aria-label={ui.mainNavLabel} className="flex flex-col">
                {nav.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={closeMenu}
                    aria-current={
                      item.href === `#${current}` ? "true" : undefined
                    }
                    className={`flex min-h-12 items-center border-b border-line font-ui text-lg font-semibold text-fg ${CURRENT}`}
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
              <div className="js-only mt-5 flex items-center justify-between gap-3">
                <span className="font-ui text-sm text-muted">
                  {ui.themeLabel}
                </span>
                <ThemeToggle />
              </div>
              <DemoLink className="ld-btn ld-btn-primary mt-5 flex min-h-12" />
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
