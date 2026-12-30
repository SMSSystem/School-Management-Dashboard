import type { ReactNode } from "react";

// The shared mini-mock pieces (LANDING_REDESIGN_SPEC.md, 7.5): simplified slices of app pages in the landing palette,
// drawn with HTML and CSS instead of screenshots. Every mock is a picture: its wrapper carries `role="img"` and a
// description, and nothing inside it can be focused, so these pieces are spans and divs, never buttons or links.
// Text stays at 0.75rem (12px) or more (5.2).

/** A page of the app: its title, an optional subtitle line (the class and its head-count) and the page's content. */
export function MockWindow({
  title,
  subtitle,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`ld-mock bg-frame-screen p-4 text-fg sm:p-6 ${className}`}>
      <p className="font-ui text-base font-bold text-heading sm:text-xl">
        {title}
      </p>
      {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      {children}
    </div>
  );
}
