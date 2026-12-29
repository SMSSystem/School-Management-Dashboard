import type { ReactNode } from "react";

// Fraunces headings. Its optical-size axis is set to the heading's size so large titles get the display cut and
// small ones the text cut (the `ld-opsz-*` classes in landing.css: 144, 96, 60, 48 and 36); one place instead of a
// copy in every section, and a class rather than a `style` attribute, for the strict CSP.
const OPSZ = {
  hero: "ld-opsz-hero",
  section: "ld-opsz-section",
  card: "ld-opsz-card",
  story: "ld-opsz-story",
  brand: "ld-opsz-brand",
} as const;

export function DisplayHeading({
  as: Tag = "h2",
  size,
  id,
  className = "",
  children,
}: {
  as?: "h1" | "h2" | "h3" | "p" | "span";
  size: keyof typeof OPSZ;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag
      id={id}
      className={`font-display font-semibold text-balance ${OPSZ[size]} ${className}`}
    >
      {children}
    </Tag>
  );
}

// The small upper-case label and h2 that open each section. `align` centres both; `tone="onDark"` for the dark bands.
export function SectionHeader({
  id,
  kicker,
  title,
  align = "start",
  tone = "default",
  children,
}: {
  id: string;
  kicker: string;
  title: string;
  align?: "start" | "center";
  tone?: "default" | "onDark";
  children?: ReactNode;
}) {
  return (
    <div
      className={`ld-reveal max-w-3xl ${align === "center" ? "mx-auto text-center" : ""}`}
    >
      <p
        className={`ld-eyebrow ${tone === "onDark" ? "text-gold" : "text-accent-text"}`}
      >
        {kicker}
      </p>
      <DisplayHeading
        id={id}
        size="section"
        className={`mt-3 text-section ${tone === "onDark" ? "text-white" : "text-heading"}`}
      >
        {title}
      </DisplayHeading>
      {/* A short gold rule under the heading: decoration only (6.1), hidden from screen readers and in high contrast. */}
      <span
        aria-hidden="true"
        className={`ld-rule mt-5 block h-1 w-12 rounded-full bg-mark ${align === "center" ? "mx-auto" : ""}`}
      />
      {children}
    </div>
  );
}
